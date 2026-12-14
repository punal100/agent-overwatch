# Changelog

All notable changes to **Agent Overwatch** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]
## [1.3.4] - 2026-12-14
Full release notes: [`docs/releases/v1.3.4.md`](docs/releases/v1.3.4.md)
### Added
- **Web Session Handoff Skill & Template (`orchestrator/skills/web-session-handoff/SKILL.md`, `orchestrator/workflows/web-session-handoff.md`):** Adds the fourth bundled Web skill and its vendor-neutral copy-paste template. The two-artifact split flushes unsaved decisions, rejected dead ends, and verified research into durable repository or Drive artifacts, then emits a `<= 20`-line pointer-only handoff prompt (`<project-id>`, repository and Drive `INDEX` pointers, `<= 5` constraints or dead ends with `WHY`, `KNOWN GAP:` lines, Stranger Test). The Incoming Session Protocol verifies `t3_thread_list(includeSubagents=true)`, the Drive `INDEX`, `docs/reference/requirements/operator-words.md`, and `TODO.md` plus active roadmaps, opens with a 1-line `Verified against:` header, then stops for the operator.
- **`web-handoff` Prompt Kind (`harness/tools/overwatch.mjs`, `installer/cli.mjs`):** `VALID_PROMPT_KINDS` grows to seven kinds, `web-handoff` joins the compact `< 500`-char pointer kinds, and `PROMPT_TEMPLATES`/`PROMPT_POINTER_TEMPLATES` carry the new handoff brief and pointer. `PROMPT_HELP`, `HELP`, and `agent-overwatch` `HELP_TEXT` list the kind; the workflow template block and `generatePrompt("web-handoff")` stay byte-for-byte identical.
- **T3 Code Shared MCP Prerequisite & `t3_mcp_servers_read` Check (`README.md`, `orchestrator/skills/t3-code-agent/SKILL.md`, `docs/tutorials/quickstart.md`, `examples/theo-t3-recommended/README.md`):** Documents that shared MCP servers (such as Context7) must be configured inside T3 Code (`Settings -> MCP Servers`, `${ENV_VAR}` or T3 secret storage) because T3 isolates provider userdata (e.g., Antigravity `antigravity-acp`), and instructs supervisors to check `t3_mcp_servers_read` early so an empty T3 MCP registry is caught before research/audit lanes run.
- **Lightweight T3 Operational Guardrails (`harness/templates/AGENTS.t3.md`, `orchestrator/skills/t3-code-agent/SKILL.md`, `docs/releases/v1.3.4.md`):** Adds four template/skill rules (with new `doctor` JS checks deferred to `v1.3.5`): T3 shared MCP free-only hierarchy (`context7` -> free-only search/fetch MCP; ban autonomous paid automation, billing/wallet, or monitor MCP tools; avoid 40+ tool bloat), `30-45` min contract-first bulk-worker slices with targeted inner tests (`1` full suite pre-commit) and Round-2 high-reasoning escalation for math/CUDA/concurrency failures, `notifyOnCompletion` (no fixed sleep loops) plus `git worktree remove` and `git worktree prune` after each verified merge, and preserving off-OS-drive host build cache env vars (`SCCACHE_DIR`, `RUSTC_WRAPPER`, `CMAKE_*_COMPILER_LAUNCHER`, `GRADLE_USER_HOME`, `CARGO_TARGET_DIR`, `GOCACHE`).
### Changed
- **Handoff Documentation & Release Bump `v1.3.4`:** Updates `package.json` (version plus the tenth test suite), managed-block template versions (`1.3.4`), `README.md`, `docs/README.md`, `orchestrator/README.md`, `docs/reference/cli-tools.md`, `docs/how-to/upgrade-prompts.md`, `.agent-harness.json`, `docs/releases/v1.3.4.md`, and `scripts/verify-release.mjs` (`web-handoff` coverage token).
### Tests
- **`tests/v134-web-handoff.test.mjs`:** Adds non-vacuous coverage for the skill frontmatter and Line-1 zero-parrot gate, the mode-neutral vocabulary and ASCII/LF hygiene of both new orchestrator files, the single fenced `text` block parity with `generatePrompt("web-handoff")`, the seven prompt kinds, the `< 500`-char pointer, end-to-end `overwatch.mjs` and `installer/cli.mjs` runs, and the release/docs indexing invariants.

## [1.3.3] - 2026-12-14
Full release notes: [`docs/releases/v1.3.3.md`](docs/releases/v1.3.3.md)
### Added
- **Session Lifecycle & Mechanical Self-Rotation (`harness/tools/overwatch.mjs`):** Adds `evaluateSessionHealth()`, `sessionHealthThresholds()`, `readSessionState()`, `recordSessionState()`, and `session-record` with fail-closed validation, atomic `.cache/overwatch-session.json` writes, and inclusive rotation cutoffs (`150` minutes, `800` items, `30` runs). `wakeup` exposes `sessionHealth` with `rotationRequired`, the `rotationDue` alias, `rotationReasons[]`, stalled-worker/parallelism-deficit warnings, research staleness, and T3 Cron Hijack Risk detection.
- **Canonical Prompt Generator & File-Backed Briefs (`harness/tools/overwatch.mjs`, `installer/cli.mjs`, `installer/install.mjs`):** Adds `prompt --kind <web-schedule|web-instructions|cron-supervisor|orchestrator-goal|worker-slice|adversarial-verifier>` with `--json`, `--brief-out <path>`, and `--pointer`, writing full briefs to gitignored `.cache/briefs/<lane>.md` and emitting capped pointers (`< 500` / `< 1,500` chars) for T3 MCP payload budgets.
- **Anti-Parroting Gate & Vendor-Neutral Web Instructions (`orchestrator/workflows/web-custom-instructions.md`, all 3 standing Web skills):** Adds the drop-in vendor-neutral Web AI custom instructions template (3 rules only) and `overwatch.mjs prompt --kind web-instructions`. Every bundled Web skill (`pc-dev-workspace`, `project-drive-sync`, `t3-code-agent`) now carries a Line-1 `MANDATORY PRE-RESPONSE GATE (ZERO-PARROT)` with a 1-line `Verified against:` header and widened casual project/dataset/asset/requirement/status triggers.
- **Requirement-Block Anti-Substitution Audit (`harness/tools/audit-guard.mjs`, `harness/tools/overwatch.mjs`):** Adds `auditRequirementBlocks()` with `requirementBlockAudit` config keys (`enabled`, `failOnFindings`, `scanPaths`, `markers`), wired into `wakeup` (`REQUIREMENT_BLOCKS` warning/critical) and `audit` Stage 4 (`invariants`) while preserving the 4-stage contract.
- **Dedicated T3 Cron Supervisor & Recovery Documentation:** Adds `docs/how-to/t3-self-rotation-and-cron.md`, `docs/how-to/web-supervision-schedule.md`, and the 8th row of the `pc-dev-workspace` preemptive/reactive recovery matrix for context bloat, auto-compaction, missed rotation, and batched MCP `400` failures. Adds `tests/v133-lifecycle.test.mjs`, `tests/v133-privacy-outline.test.mjs`, `tests/v133-audit-config-cli.test.mjs`, and `tests/v133-docs-templates.test.mjs` to `npm test`.
### Changed
- **CLI & Doc Parity (`installer/cli.mjs`, `installer/install.mjs`, `docs/reference/cli-tools.md`):** `agent-overwatch audit` forwards `--strict` to `runAudit`; `HELP_TEXT` accurately describes `prompt --kind` and `session-record` telemetry merging; the CLI reference documents real `prompt --json` fields, session-record flags, `sessionHealth`, and `requirementBlockAudit` blocks and moves the payload/compaction brief caps section below all `overwatch.mjs` command bullets.
- **Release Bump `v1.3.3`:** Updates `package.json`, `README.md`, `docs/README.md`, `docs/reference/cli-tools.md`, managed-block template versions (`1.3.3`), `.agent-harness.json`, `CHANGELOG.md`, and `docs/releases/v1.3.3.md`; `scripts/verify-release.mjs` covers the new prompt/session-record CLI tokens.
### Fixed
- **Atomic Prompt Pointer Validation (`harness/tools/overwatch.mjs`):** `prompt --brief-out` now validates `buildPromptPointer()` before writing the brief file, so an oversized path throws `PROMPT_POINTER_TOO_LONG` (exit `1`) without leaving an orphan file on disk.
- **Accurate Prompt & Session Health Documentation:** Removes inaccurate `skills[]` prompt JSON claims and legacy `minutes/items/runs/tokens` sessionHealth wording; `sessionHealth.rotationDue` is now a live alias of `rotationRequired` in both present and absent states.

## [1.3.2] - 2026-12-13
Full release notes: [`docs/releases/v1.3.2.md`](docs/releases/v1.3.2.md)
### Added
- **Multi-Stage Adversarial Audit Command (`harness/tools/overwatch.mjs`, `harness/tools/audit-guard.mjs`, `installer/cli.mjs`):** Adds `overwatch.mjs audit` and `agent-overwatch audit` (`--stage all|privacy|hardcodes|diataxis|invariants`, `--json`, `--redact-paths`) reporting stage-by-stage pass/warn/fail verdicts and millisecond timings across bug/hygiene/privacy/integrity, configurable `hardcodeAudit` static checks, strict Diataxis documentation validation (`diataxisEnforce`, `diataxisAllowedExtraDirs`), and runtime formal invariant probes. Also exposes `agent-overwatch verify` directly on the package CLI and `--json` / `--diataxis` on `audit-guard.mjs`.
- **Zero-Dependency Deterministic Property-Based Test Suite (`tests/properties.test.mjs`):** Adds 10 deterministic seeded property suites (`OVERWATCH_PROP_SEED`) covering `reconcileManagedBlock` idempotency/BOM/CRLF/fences, malformed marker rejection, `HARD_ZERO_TOLERANCE_KINDS` un-bypassability, same-line token isolation, whole-file vs. line-by-line privacy scanner formal equivalence, UNC/literal-`$`/dot-dir/spaced-username detection, adversarial manifest rejection, dry-run zero-mutation, `checkGitSafety` subdirectory/worktree/`GIT_DIR` containment, `hardcodeAudit`, and strict Diataxis validation.
- **Diataxis Architecture Essay (`docs/explanation/multi-stage-audit-and-invariants.md`):** Documents the always-on skeptical dual-plane stance, 4-stage audit, formal invariants, 3-stage performance protocol, forum/guideline-backed UI/UX usability proof, and Diataxis compass.
### Changed
- **Profiled Performance Optimizations (`harness/tools/overwatch.mjs`, `harness/tools/audit-guard.mjs`, `harness/tools/privacy-scan.mjs`, `harness/tools/drive-code-sync.mjs`):** Eliminates triple privacy/doc scans inside `overwatch.mjs verify`, shares tracked-file and identity inventories across stages, overlaps async external probes (`git`, `rclone`, optional T3 CLI) with local filesystem scanning, caches Markdown reads once per file in `audit-guard.mjs`, adds formally verified whole-file candidate-line pre-filtering in `privacy-scan.mjs`, emits `durationMs` per check/stage, and hoists raw sleep literal in `drive-code-sync.mjs` to `LOCK_POLL_INTERVAL_MS`.
- **`clig.dev` CLI Ergonomics & Always-On Skeptical Governance (`installer/cli.mjs`, `harness/tools/overwatch.mjs`, `harness/templates/AGENTS*.md`, `orchestrator/skills/`):** Groups the five everyday commands (`init`, `adopt`, `upgrade`, `verify`, `audit`) first in `--help` with copy-paste examples, improves actionable refusal/error next-step hints, embeds the skeptical research, 4-stage audit, 3-stage optimization, UI/UX usability proof, and strict Diataxis protocols across public governance templates and skills, enables `diataxisEnforce: true` in `.agent-harness.json`, and adds `--allow-untagged` + Diataxis enforcement to `scripts/verify-release.mjs`.
- **Release Bump `v1.3.2`:** Updates `package.json`, `README.md`, `docs/README.md`, `docs/tutorials/quickstart.md`, `docs/reference/cli-tools.md`, `docs/reference/configuration.md`, `orchestrator/README.md`, managed-block template versions (`1.3.2`), `.agent-harness.json`, `CHANGELOG.md`, and `docs/releases/v1.3.2.md`.
### Fixed
- **Trailing-Hyphen Secret & Drive ID Word-Boundary Bypass (`harness/tools/privacy-scan.mjs`):** Property-based testing uncovered that `\b` failed to match Google API keys, OpenAI keys, Slack tokens, JWTs, and bare Google Drive IDs ending in `-`; switched boundaries to `(?<![A-Za-z0-9_-])` / `(?![A-Za-z0-9_-])`.
### Security
- Enforces `diataxisEnforce`, `hardcodeAudit`, `privacy.truncated === false`, and 100% config/CLI doc coverage continuously through `overwatch.mjs audit` and `scripts/verify-release.mjs`.

## [1.3.1] - 2026-12-13
Full release notes: [`docs/releases/v1.3.1.md`](docs/releases/v1.3.1.md)
### Added
- **Managed vs. Project-Owned `AGENTS.md` Blocks (`harness/templates/AGENTS.md`, `harness/templates/AGENTS.t3.md`, `harness/tools/harness-config.mjs`):** Delimits overwatch-managed governance blocks with explicit versioned markers (`<!-- overwatch:managed:start version="1.3.1" -->` ... `<!-- overwatch:managed:end -->`). `inspectManagedBlock()`, `extractManagedBlock()`, and `reconcileManagedBlock()` atomically replace only the managed block while leaving 100% of project-owned sections untouched and failing closed (`MALFORMED_MANAGED_BLOCK`) on malformed markers.
- **Declarative `.agent-harness.json` Hooks, Allow-List, Forbidden Terms & Core Manifest (`harness/tools/harness-config.mjs`, `.agent-harness.manifest.json`):** Adds fail-closed validation and defaults for `cockpit` (default `"t3"`), `t3` (`t3.mode`, default `"mcp"`), `verifyHooks` (argv-only repo-specific verification hooks), `privacyAllow` (declarative fixture allow-list), and `forbiddenHarnessTerms` (enforced by `audit-guard.mjs` and `overwatch.mjs doctor`). Generates a deterministic LF-normalized SHA-256 `.agent-harness.manifest.json` for installed core tools.
- **Composite `overwatch.mjs verify` Command (`harness/tools/overwatch.mjs`, `harness/templates/agentScripts.test.mjs`):** Single deterministic verification entry point running `audit-guard`, `privacy-scan`, `doctor`, `agentScripts.test.mjs` (when present), and all configured `verifyHooks` with structured `--json` and human-readable summaries and a single exit code (`0` pass, `1` fail).
- **Ergonomic Adoption & Upgrade CLI with Git Safety Guard (`installer/install.mjs`, `installer/cli.mjs`, `harness/tools/overwatch.mjs`):** Adds `overwatch.mjs init`, `adopt`, and `upgrade` (plus `agent-overwatch adopt` and `upgrade`) with `--cockpit`, `--dry-run`, `--apply`, `--force`, `--include-legacy`, `--skip-verify`, and `--source`. `adopt` and `upgrade` default to non-mutating `--dry-run` previews; `adopt --apply` preserves existing `AGENTS.md` rules, docs, config keys, and custom `scripts/agent/*` scripts; `upgrade --apply` checks SHA-256 manifest hashes, updates unmodified core tools + managed `AGENTS.md` block, protects locally modified core tools (exit `2` unless `--force`), and runs `overwatch verify`. Pre-write Git safety checks refuse `.git/index.lock` (including worktree locks) and overlapping uncommitted changes unless `--force` is passed.
- **First-Class T3 MCP Mode (`harness/tools/overwatch.mjs`, `harness/tools/t3-ctl.mjs`):** Adds `T3_STATUS.MCP` and `T3_STATUS.DISABLED`. `overwatch wakeup` and `overwatch doctor` report healthy MCP-orchestrated status when `t3.mode: "mcp"` instead of `UNSUPPORTED_SHIM` warnings, while keeping legacy OpenCode, Antigravity, and inbox-watchdog probes disabled by default under `cockpit: "t3"`.
### Changed
- **Cockpit-Strict Default (`cockpit: "t3"`):** T3 Code is the default cockpit across templates, `init`, `adopt`, and `upgrade`. Under `cockpit: "t3"`, only the 10 T3-relevant core tools (`T3_CORE_TOOL_FILES`) are installed into `scripts/agent/`, omitting `opencode-ctl.mjs`, `inbox-watchdog.mjs`, and non-T3 adapters unless explicitly opted in. `overwatch.mjs` lazily imports optional legacy helpers so T3-only installs never fail with missing-module errors.
- **Hardened `privacy-scan.mjs`:** Honors declarative `privacyAllow` rules from `.agent-harness.json`, recognizes clearly synthetic Windows verbatim (`\\?\`) and placeholder UNC (`\\server\share`) unit-test path fixtures without false positives, adds explicit `t3-connect-url` detection for `*.t3.codes` URLs, and enforces hard zero-tolerance (`HARD_ZERO_TOLERANCE_KINDS`) so `privacyAllow` can never waive real identities, workstation hostnames, `*.t3.codes` URLs, secrets, or private router/model slugs.
- **Release Bump `v1.3.1`:** `package.json`, `README.md`, `harness/README.md`, `docs/README.md`, `.agent-harness.json`, `docs/reference/configuration.md`, `docs/reference/cli-tools.md`, `docs/tutorials/quickstart.md`, `CHANGELOG.md`, and curated release notes move to `1.3.1`.
### Tests
- **`v1.3.1` Integration & Regression Suite (`tests/v131.test.mjs`, `installer/install.test.mjs`, `tests/release.test.mjs`):** Adds temp-git-repo integration coverage for greenfield `init` (including running installed T3-only `scripts/agent/overwatch.mjs verify`), brownfield `adopt` (`--dry-run` non-mutation + `--apply` preservation of `AGENTS.md`, docs, config, and custom scripts), `upgrade` (unmodified tool update, managed-block replacement with pre/post project-rule preservation, locally modified tool conflict protection, `--force` backup/overwrite, and post-apply `verify`), `.git/index.lock` and overlapping dirty-file refusal, composite `verify` + `verifyHooks` (`PASS`/`WARN`/`SKIP`/`FAIL`), `privacyAllow` + synthetic Windows verbatim fixtures + hard zero-tolerance enforcement, `forbiddenHarnessTerms`, `t3.mode: "mcp"` wakeup/doctor, and `v1.3.1` release/documentation coverage parity.
### Security
- Hard zero-tolerance privacy categories (`HARD_ZERO_TOLERANCE_KINDS`) cannot be suppressed by declarative `privacyAllow` entries; `verifyHooks` execute argv-only without a shell and confine `cwd` inside the repository; pre-write symlink and Git safety guards abort before touching disk.

## [1.3.0] - 2026-12-13
Full release notes: [`docs/releases/v1.3.0.md`](docs/releases/v1.3.0.md)
### Added
- **Theo T3 Code Cockpit (`harness/tools/t3-ctl.mjs`, `harness/tools/overwatch.mjs`, `orchestrator/skills/t3-code-agent/SKILL.md`):** Host-local, argv-only wrapper over the `t3` CLI with `status`, `threads`, `launch`, `send`, `wait`, `read`, `interrupt`, `worktrees`, and `env`. Resolves the binary through `--t3-bin` -> `AGENT_OVERWATCH_T3_BIN` -> `t3Bin` -> `where`/`which`, refuses Windows `.cmd`/`.bat` shims (`UNSUPPORTED_SHIM`, exit `4`), pins provider/model and verifies the started thread's tuple (reading `thread show --json` when `t3 v0.1.16`'s start payload omits it; `T3_MODEL_DRIFT`, exit `3` on mismatch or an unverifiable model), refuses cross-repo threads, and serializes launches on the shared OS-temp lease. `launch --plan` validates and prints the resolved plan (project, model, workspace strategy, lease key, dirty-tree verdict) without acquiring the lease or starting a thread; `--workspace worktree|root`, `--base-ref`, `--allow-dirty`, and `--message -` are documented. `overwatch wakeup` adds `report.t3` plus `T3_THREAD_NEEDS_INPUT`/`T3_THREAD_STALE`/`T3_DUPLICATE_WRITERS` warnings, `overwatch t3` delegates to `t3-ctl.mjs`, and `doctor` adds WARN-only `t3-cli`/`t3-version`/`t3-auth` checks. The `t3-code-agent` skill documents OAuth MCP setup, access scopes, launch/worktree isolation, wait/read/steer discipline, messaging, queue control, context transfer, schedules, PR watches, and the CLI parity boundary; cockpit precedence is explicit in `pc-dev-workspace`.
- **OpenCode CLI Transport Fallback (`harness/tools/opencode-ctl.mjs`, `harness/tools/harness-config.mjs`):** `--transport <auto|http|cli>` probes HTTP first and falls back to `opencode api <METHOD> <ROUTE>` on `ECONNREFUSED`, `401`, or a probe timeout in `auto`; an explicit `--url`/`OPENCODE_SERVER_URL` disables fallback. `--bin`/`OPENCODE_BIN` select a non-PATH CLI, the HTTP password is stripped from the CLI child, Windows `.cmd`/`.bat` shims are refused with `UNSUPPORTED_SHIM`, and structured payloads report `transport: "http" | "cli"`. Read-only `wakeup` stays HTTP-only under `auto` unless `openCodeTransport: "cli"` is explicit.
- **Generic Opt-In Swarm Overlay (`harness/tools/swarm-plan.mjs`, `harness/tools/harness-config.mjs`, `docs/explanation/swarm-overlay.md`, `docs/how-to/run-an-opt-in-swarm.md`):** `swarmEnabled` is off by default. Demand-driven scaling uses one coordinator, one implementer per independently writable task, read-only scouts per workstream (or `--scouts`), and one verifier gate. `swarmConcurrencyMode: "demand"` with `swarmMinConcurrentSessions: null` and `swarmMaxConcurrentSessions: null` imposes no artificial floor or ceiling; configured bounds and `--max-sessions` fail closed (`SWARM_BOUNDS`), and min greater than max is refused at load. `swarm-plan.mjs --phase <active|feature-complete|turn-end> --pressure <none|elevated|severe>` is a deterministic dry run; `elevated` holds new lanes while the coordinator continues and `severe` pauses every lane. An interactive-only provider assigned to an automated or fan-out lane fails closed with `SWARM_TOS_VIOLATION`.
- **Native T3 Messaging, Scheduling & PR Watches (`orchestrator/skills/t3-code-agent/SKILL.md`, `orchestrator/workflows/scheduled-wakeup.md`, `orchestrator/workflows/recovery-playbooks.md`):** Documents `t3_thread_send` (`auto`/`queue`/`steer`/`restart`), incremental `t3_thread_read`, completion callbacks, `t3_queue` control, and `t3_thread_transfer` (`fork`/`merge_back`). `schedule_task` replaces host cron with `interval` (minimum `60000` ms), `fixed_time`, `once`, and signed `webhook` triggers; `bindToCurrentThread: true` + `freshSession: true` keeps wakeups visually continuous without context rot. `watch_pull_request` wakes on failed or passed required checks, comments, reviews, conflicts, and merge/close; webhook payloads are treated as untrusted input.
- **Three Ready-to-Use Example Sets (`examples/`):** `theo-t3-recommended/` is the pure T3 cockpit with no blocking inbox loop; `single-harness-non-t3/` covers one OpenCode, Antigravity, or generic CLI harness; `combined-harness-non-t3/` covers OpenCode plus Antigravity with single-writer and ToS separation. Each set ships a README, `AGENTS.md`, `SKILLS.md`, and a validated `.agent-harness.json`. `inbox-watchdog.mjs --wait` and `_handoff/inbox/` polling remain optional compatibility boilerplate for non-T3 harnesses.
- **Per-Session `/goal` Discipline (`orchestrator/skills/*`, `examples/*`):** Every dispatched, companion, audit, or rotated session across T3 Code, OpenCode, Antigravity, and generic CLIs opens with its own `/goal` (Objective, Target Worktree/Files, Hard Constraints, Evidence-Backed Completion Conditions). Antigravity uses native `/goal <Instructions>` (`[/goal](slashCommand;goal) <Instructions>` when rotating through `ConversationService`); OpenCode and harnesses that do not expand leading slash commands use a structured `Session /goal` block or a registered `session.command`. Numbered goals are recorded with `record-prompt.mjs --kind goal`, and no goal is complete before verification exits `0`.
### Changed
- **Release Bump `v1.3.0`:** `package.json`, `README.md`, `docs/README.md`, `.agent-harness.json`, `CHANGELOG.md`, and curated release notes move to `1.3.0`; `package.json` `files` now includes `examples/`; `v1.2.0` remains documented historically.
- **CLI Documentation Parity (`docs/reference/cli-tools.md`, `docs/how-to/run-an-opt-in-swarm.md`, `examples/*/AGENTS.md`):** Documents `launch --message/--workspace/--base-ref/--plan/--wait`, `--t3-bin`, `opencode-ctl --bin`, `swarm-plan --scouts`, the corrected usage (`1`) versus project-guard (`2`) exit codes, and the real pressure behavior (held lanes, not a trimmed roster).
- **Overwatch Doctor Tool List (`harness/tools/overwatch.mjs`, `harness/tools/harness-config.mjs`, `installer/install.mjs`):** Required tools come from canonical `TOOL_FILES` in `harness-config.mjs`, which is always installed into `scripts/agent/`, so installed projects detect every missing helper without importing package-only installer code.
### Fixed
- **Spaced/AppData Workspace Permission False Positive (`harness/tools/opencode-ctl.mjs`, `tests/tools.test.mjs`):** `approve-safe` denied in-repo reads whenever the workspace path contained `AppData/Local` or `AppData/Roaming` (spaced Windows profiles and T3 worktrees), because the credential-store pattern ran before repo-scope resolution. AppData now counts as a credential read only when the exact path is outside the resolved repo scope; every AppData occurrence is checked so an in-scope path cannot launder a relative one; spaced-path spans advance the tokenizer so a `/src/a/file.js` segment is not mistaken for a new MSYS drive; relative AppData reads still deny, and out-of-repo/traversal/credential guards are unchanged.
- **Cross-Repo Thread Membership Fail-Closed (`harness/tools/t3-ctl.mjs`):** A thread id must appear in the `--repo` project's thread list even when that list is empty or `projectId` is absent (`CROSS_REPO_REFUSED`, exit `2`); an external T3-managed worktree is accepted only when it is the project root or a git worktree registered to it.
- **Shared Cross-Cockpit Launch Lease (`harness/tools/harness-config.mjs`, `t3-ctl.mjs`, `opencode-ctl.mjs`):** Both launch paths hash the same canonical workspace directory into `agent-overwatch-launch-<sha256>.lock`, so T3 launch and OpenCode spawn genuinely contend on one OS-temp lease.
- **Verifier ToS & Swarm Exit Codes (`harness/tools/harness-config.mjs`, `harness/tools/swarm-plan.mjs`):** Interactive-only providers are refused in automated verifier lanes (`SWARM_TOS_VIOLATION`), and `runSwarmCli` preserves config-guard exit `2` for `SWARM_TOS_VIOLATION`/`SWARM_BOUNDS`.
- **Installed Doctor Tool Coverage (`harness/tools/harness-config.mjs`, `installer/install.mjs`, `harness/tools/overwatch.mjs`):** Canonical `TOOL_FILES` lets `overwatch doctor` detect missing helpers in installed projects that have no `installer/` directory.
- **T3 Wait Semantics & Numeric Guards (`harness/tools/t3-ctl.mjs`):** `--wait-sec` is strictly the shared-lease queue timeout; `launch --wait`/`send --wait` release the lease/turn first and poll with `--wait-ms` (default `60000`). Non-numeric timeout/wait/poll/messages/wait-sec values exit `1`, positional arguments follow `--`, and `probeT3` uses the git top-level.
### Tests
- **`v1.3.0` Regression Assertions (`tests/tools.test.mjs`, `tests/release.test.mjs`, `installer/install.test.mjs`):** Pins T3 probe/guard/timeout behavior, exact `t3 v0.1.16` wire payloads (`thread start` `{threadId, projectId, runId}` followed by flat `thread show` `providerInstanceId`/`model`, matching and drifted), `launch --plan` (no lease, no thread, dirty-tree refusal, `--allow-dirty` verdict, misplaced flag), cross-repo membership fail-closed plus external registered worktrees, shared T3/OpenCode lease contention, `--wait` lease release before polling and `--wait-ms`, numeric flag fail-closed guards, OpenCode HTTP-to-CLI fallback and Windows shim refusal, double-AppData and spaced single-letter path regressions, demand scaling/pressure/bounds source/ToS failures (including verifier), config-guard swarm exit codes, additive wakeup telemetry and installed doctor fallback, all three example configs against `validateHarnessConfig()`/`loadHarnessConfig()`, and `v1.3.0` SemVer/tag/release-note parity.
### Security
- No runtime dependencies, no shell strings, no credentials read or printed, and no personal paths, names, hostnames, environment/thread IDs, Drive IDs, real `t3.codes` URLs, or private model/router flags in tracked files. `verify-release.mjs` and `privacy-scan.mjs` gate the full tracked tree.

## [1.2.0] - 2026-12-13

Full release notes: [`docs/releases/v1.2.0.md`](docs/releases/v1.2.0.md)

### Added

- **Schema-Aware OpenCode Control (`harness/tools/opencode-ctl.mjs`, `installer/install.mjs`):** Adds `active`, `spawn`, `steer`, `interrupt`, `approve-safe`, `dedup`, and `context` over the live `/openapi.json`. Every command requires `--repo <path>` and intersects `/api/session/active` with `directory`-scoped session listings, refusing cross-repo interrupts. `spawn` requires an explicit absolute `--dir` inside the repo (refusing the home directory, filesystem roots, and home ancestors), takes a per-worktree single-writer lock, pins `model: {providerID, id, variant}` at create time, and verifies the returned `location.directory` plus model tuple (`DIR_DRIFT` / `MODEL_DRIFT`). `approve-safe` is deny-by-default: it inspects both `resources` and `metadata.command`, rejects chained/piped commands, credential reads, destructive deletes, force pushes, traversal, out-of-repo access, and dangerous flags, approves only a narrow read/test/git allowlist as `"once"` (never `"always"`), negotiates the live `decision`/`reply` reply field, retries once on a 400 schema mismatch, and writes an audit log. `context` uses `percent` of the model window from `/api/experimental/session/<id>/context/usage` and reports `UNKNOWN` when that experimental endpoint is unavailable.
- **Git-Whitelist Drive Sync (`harness/tools/drive-code-sync.mjs`):** Builds the upload list strictly from `git ls-files -z`, filters secrets, binaries, model weights, media, heavy build directories, and oversized files in JavaScript before writing a validated UTF-8 no-BOM list (no CR/NUL, forward slashes), then defaults to `rclone copy --files-from-raw`. `--prune-remote` opts into `sync --delete-excluded` only after a dry-run preflight and a `--max-delete-pct 5` guard. Mandatory guards abort on an empty list (never forceable), `--min-files 10`, a >50% shrink versus the previous run, or payloads above `--max-mib 250`. A machine-wide OS-temp lock with stale-PID takeover, tombstone-rename TOCTOU protection, and `--wait-sec` queueing prevents cross-repo contention; the tool resolves `rclone.conf` explicitly (never reads or prints credentials), reconstructs stripped `APPDATA`/`HOME`, and paces with `--transfers 3 --checkers 6 --fast-list --drive-pacer-min-sleep 100ms --tpslimit=8`.
- **Unified Wakeup / Doctor (`harness/tools/overwatch.mjs`):** One deterministic command replaces fragile inline shell one-liners: disk headroom, git branch/HEAD/dirty/untracked, worktree merged/superseded evidence plus removal preconditions, `audit-guard` counts, inbox readiness/warnings, repo-scoped OpenCode context pressure, Antigravity composite liveness, rclone lock state, and Drive `INDEX` staleness. `doctor` reports PASS/WARN/FAIL for Node, git, rclone, config resolution, installed or sibling tools, disk, lock, Antigravity data, privacy, links, and AI-packet pollution. `--redact-paths` makes diagnostics safe to paste into public issues.
- **High-Precision Privacy Scanner (`harness/tools/privacy-scan.mjs`, `harness/tools/audit-guard.mjs`, `scripts/verify-release.mjs`, `tests/release.test.mjs`):** Scans **every git-tracked text file** (not just Markdown) for personal Windows/POSIX/WSL paths, UNC shares, OS volumes, operator identities, workstation hostnames, private `.local`/`.lan` names, RFC1918/link-local addresses, real Google Drive folder IDs, and credential-shaped tokens. The scanner derives the only public allow-token from `package.json`, supports an inline `privacy-allow` exemption, reports truncation, and now gates both `audit-guard` and `verify-release`.
- **Antigravity Composite Liveness & Rotation Scaffold (`harness/tools/overwatch.mjs`, `harness/adapters/antigravity/`):** Liveness is tri-state (`ACTIVE` / `IDLE` / `STOPPED` / `UNKNOWN`) and fails toward `ACTIVE`: it combines process liveness, `not_fully_idle` (read-only SQLite via optional `node:sqlite` or the `sqlite3` CLI, with a `30m` quiet floor), child-subagent activity, and transcript recency. A missing or unreadable signal is `UNKNOWN`, never a false `IDLE`. The generic PS1/SH rotation companions gain output-marker and inline-prompt parity.

### Changed

- **Watchdog Cadence (`harness/tools/inbox-watchdog.mjs`):** Defaults `--timeout-sec` to `3600` to match the documented one-hour wakeup cadence, records `clean_expiry` and removes the lock on a normal timeout, and adds `warnings[]` for `_staging/` drafts older than `15m`, unread `inbox/` packets older than `5m`, and a missing watcher.
- **Hysteresis Prompt Archiving (`harness/tools/record-prompt.mjs`, `harness/tools/harness-config.mjs`):** The active ceiling is `15 KiB` (`15360`). Crossing `archiveHysteresisBytes` drains oldest completed entries to `archiveWatermarkBytes` (`10.5 KiB`), ending per-prompt churn. The AI-packet guard is now score-and-shape based (>=3 corroborating signals plus packet-shaped lines), ignores ordinary human prose, offers `--allow-ai-packet`, and returns distinct exit codes (`2` rejected, `3` over-ceiling with nothing written).
- **CLI Surface (`docs/reference/cli-tools.md`, `docs/reference/configuration.md`):** Documents the new verbs, flags, eight installed tools, ten new configuration keys, and explicit `--help`. `codex` is documented as the generic adapter instead of an implied dedicated projection.
- **Installed Template Genericization (`harness/templates/AGENTS.md`, `README.md`, `orchestrator/README.md`, `docs/how-to/supervise-from-web-ai.md`):** Replaces private bridge product names in shipped templates with "your self-hosted Remote MCP bridge", and corrects adapter claims to the five shipped adapters plus the generic CLI fallback.
- **Release Bump to `v1.2.0`:** `package.json`, `README.md`, `docs/README.md`, `CHANGELOG.md`, and the curated release notes move to `1.2.0`; `v1.1.8` remains documented historically.

### Fixed

- **Release Gate False Positive:** The release test now scans the `git ls-files` tracked set instead of walking `.cache/`, so a realistic audit brief or other gitignored scratch file can no longer turn `npm test` red.
- **Worktree Safety Reporting:** `overwatch.mjs` counts untracked files separately from tracked modifications, reads the `locked` state, excludes the main worktree, and prints a `removable` list only when merged, clean, unlocked, and non-main.
- **CI Parity (`.github/workflows/`):** Adds a macOS job and runs `npm run release:check` plus `npm run pack:check` in the release workflow.

### Tests

- **`v1.2.0` Regression Assertions (`tests/tools.test.mjs`, `tests/release.test.mjs`, `installer/install.test.mjs`):** Adds positive privacy-detection tests (real leaks must fail, placeholders must pass), repo-scope and spawn-directory guards, model-reference parsing and drift semantics, permission deny/allow classification (including `.env`, traversal, `-delete`, `sudo`, force-push, out-of-repo writes), schema reply-field negotiation, drive-sync whitelist filtering and guard ladder, lock takeover/contention, hysteresis archiving, AI-packet false-positive fixtures, Antigravity composite liveness, and installed-tool coverage for all eight helpers.

### Security

- No runtime dependencies, no shell-string subprocesses, no credentials read or printed, and no personal paths, hostnames, router identifiers, or real Drive IDs in tracked files. `verify-release.mjs` now fails on any privacy finding across the tracked set.

## [1.1.8] - 2026-12-12

Full release notes: [`docs/releases/v1.1.8.md`](docs/releases/v1.1.8.md)

### Added

- **OpenCode v2.5+ Native `opencode api` Control Surface (`orchestrator/skills/opencode-agent/SKILL.md`, `orchestrator/workflows/scheduled-wakeup.md`, `orchestrator/workflows/recovery-playbooks.md`, `docs/how-to/supervise-from-web-ai.md`, `README.md`):** Documents the non-blocking control plane that replaces blocking-wrapper timeouts and PID hunting. Every v2.5+ route uses the `/api/...` prefix while legacy v1 `/session/...` and `/abort` answer with HTML or `HTTP 405`; `GET /api/session/active` is checked before dispatching so a timed-out wrapper never leaves a colliding duplicate turn on the shared background service; `POST /api/session/<id>/interrupt` stops a stuck turn cleanly before any orphaned child PID is killed; durable-inbox dispatch (`POST /api/session` then `POST /api/session/<id>/prompt` with JSON `{"text":"..."}`) keeps long runs streaming live in Desktop instead of blocking the `run_command` wrapper into a timeout; `GET /api/experimental/session/<id>/context/usage` provides the live `~200K` token check; `GET /api/session/<id>/inbox`, `/permission`, and `/form` surface queued, blocked, or permission-gated prompts; and `POST /api/session/<id>/background` moves a blocking tool call aside instead of aborting the session.
- **Single-Flight `rclone` Drive Sync Rule (`orchestrator/skills/project-drive-sync/SKILL.md`, `orchestrator/workflows/scheduled-wakeup.md`, `orchestrator/workflows/recovery-playbooks.md`, `docs/how-to/supervise-from-web-ai.md`, `README.md`):** Google Drive sustains only ~`2-3` files/sec, so concurrent `rclone sync` runs into the same Drive folder cause `HTTP 403 userRateLimitExceeded` stalls, retry storms, and duplicate uploads. The rule requires verifying zero active `rclone` processes before starting, syncing one repository at a time sequentially, tuning with `--transfers 4 --checkers 8 --fast-list`, pointing `--config` at the standard per-user `rclone.conf` without printing it, and treating `403 userRateLimitExceeded` as back-pressure rather than corruption.
- **Colliding-Session Recovery Playbook (`orchestrator/workflows/recovery-playbooks.md`):** Adds a sixth scenario for a duplicate session left behind by a timed-out wrapper: interrupt the stale turn first, verify it stopped, then dispatch the replacement through the durable inbox, killing orphaned child PIDs only if the subprocess survives the interrupt.

### Changed

- **Release Bump to `v1.1.8`:** `package.json`, `README.md`, `docs/README.md`, `CHANGELOG.md`, and the curated release notes move to `1.1.8`; the v1.1.7 ultra-minimal 3-tool profile work stays intact and historically documented.

### Tests

- **`v1.1.8` Regression Assertions (`tests/tools.test.mjs`, `tests/release.test.mjs`):** Pins the `/api/session/active` anti-collision check, `POST /api/session/<id>/interrupt` before PID hunting, durable-inbox `POST /api/session` + `/prompt` dispatch, `/api/experimental/session/<id>/context/usage` token probe, `/inbox`/`/permission`/`/form`/`/background` probes, the legacy `/session/...` and `/abort` `HTTP 405` warning, and the single-flight `rclone` rule (`--transfers 4 --checkers 8 --fast-list`, `403 userRateLimitExceeded`) across the skill, both workflows, the how-to, and the README, plus release-note and SemVer tag parity at `v1.1.8`.

### Security

- No new runtime dependencies, config keys, secrets, personal paths, hostnames, router identifiers, or Drive IDs; the new guidance is 100% generic and public.

## [1.1.7] - 2026-12-12

Full release notes: [`docs/releases/v1.1.7.md`](docs/releases/v1.1.7.md)

### Changed

- **Ultra-Minimal 3-Tool Remote MCP Profile (`orchestrator/skills/pc-dev-workspace/SKILL.md`, `orchestrator/README.md`, `orchestrator/workflows/scheduled-wakeup.md`, `orchestrator/workflows/recovery-playbooks.md`, `docs/how-to/supervise-from-web-ai.md`, `docs/README.md`, `README.md`):** Tightens the recommended bridge surface from nine tools to exactly `run_command`, `read_image`, and `write_file`, while disabling the job quartet (`start_job`, `get_job_output`, `list_jobs`, `stop_job`), `read_file`, `notify_user`, `git_*`, GUI/mouse/keyboard/window/clipboard, `browser_*`, `obsidian_*`, `agent_bootstrap`/`memory_*`/`prompt_*`, and redundant filesystem/process/OS helpers - roughly `95%` tool-schema context reduction. `run_command` now carries the whole surface: batched checks, `git`/log reads, and every harness launch, which the bridge auto-promotes into a tracked background job with a `job_id` and log path. `read_image` keeps local visual spot-checks, `write_file` stages packets without shell quoting or PowerShell backtick hazards, and the documented 2-tool `run_command` + `read_image` variant remains viable. Zero `git_*` single-writer overlap is preserved because normal `git` runs locally or inside the single batched `run_command`.
- **Strict 0-1 Call-Per-Turn Budget & Zero-Probe / No-Polling Discipline:** Restates `0` Remote MCP calls while planning, discussing, or drafting prompts; at most `1` call per turn - either a dispatching `run_command` whose long launch is auto-promoted into a tracked background job, or one batched read-only `run_command` for a wakeup/status check. Forbids immediate and back-to-back polling of a freshly dispatched job, forbids standalone `get_system_info` probes, trusts clean `exit_code: 0` output without redundant re-verification, and keeps dispatch scratch files in repo-local `.cache/`.
- **Initial + In-Between Verbatim Operator-Words Capture:** Re-verified as the standing standard across the skill, recovery playbooks, supervision how-to, and harness templates - both the initial prompt and every substantive in-between follow-up, correction, `/btw` note, or refinement are recorded verbatim in `operator-words.md`, with superseded entries moved verbatim into `operator-words-archive/` shards as the `< 15 KB` active cap approaches.

### Tests

- **`v1.1.7` Regression Assertions (`tests/tools.test.mjs`, `tests/release.test.mjs`):** Pins the ultra-minimal 3-tool profile (`run_command`, `read_image`, `write_file`) across the skill, both READMEs, the supervision how-to, the scheduled-wakeup workflow, and the recovery playbooks; asserts the `~95%` schema-reduction claim, the 2-tool fallback, `run_command` background-job auto-promotion, the 0-1 call-per-turn / no-immediate-or-back-to-back-polling / no-standalone-`get_system_info` budget, initial + in-between verbatim operator-words archival, and release-note plus SemVer tag parity at `v1.1.7`.

### Security

- No new runtime dependencies, config keys, secrets, personal paths, hostnames, router identifiers, or Drive IDs; release notes and docs remain generic and public.

## [1.1.6] - 2026-12-12

Full release notes: [`docs/releases/v1.1.6.md`](docs/releases/v1.1.6.md)

### Changed

- **Lean 9-Tool Remote MCP Profile (`orchestrator/skills/pc-dev-workspace/SKILL.md`, `orchestrator/README.md`, `docs/how-to/supervise-from-web-ai.md`, `README.md`):** Recommends enabling only `start_job`, `get_job_output`, `list_jobs`, `stop_job`, `run_command`, `read_file`, `write_file`, `read_image`, and `notify_user`, while disabling every other built-in bridge tool - `git_*`, GUI/mouse/keyboard/window/clipboard, `browser_*`, `obsidian_*`, `agent_bootstrap`/`memory_*`/`prompt_*`, redundant filesystem/process/OS helpers, `take_screenshot`, and `prevent_sleep`. The trimmed profile removes roughly `80%` of tool-schema context bloat and creates zero `git_*` single-writer overlap because normal `git` runs in the local harness or inside one batched `run_command`.
- **Strict 1-Call-Per-Turn Budget & Zero-Probe / No-Polling Discipline (`orchestrator/skills/pc-dev-workspace/SKILL.md`, `orchestrator/workflows/scheduled-wakeup.md`, `orchestrator/workflows/recovery-playbooks.md`, `docs/how-to/supervise-from-web-ai.md`, `README.md`):** Requires `0` Remote MCP calls while planning, discussing, or drafting prompts; exactly `1` `start_job` when dispatching, then stop and return the `job_id` without polling `get_job_output` immediately or back-to-back; and exactly `1` batched `run_command` (or `1` `get_job_output`) for a wakeup/status check, trusting clean `exit_code: 0` output without redundant re-verification. Drops standalone `get_system_info` probes in favor of confirming declared tools in context and folding disk/RAM checks into the single batched command, and keeps dispatch scratch files in repo-local `.cache/` so workspace path guards never reject a `start_job`.
- **Initial + In-Between Verbatim Operator-Words Capture (`orchestrator/skills/pc-dev-workspace/SKILL.md`, `orchestrator/workflows/recovery-playbooks.md`, `docs/how-to/supervise-from-web-ai.md`, `harness/templates/AGENTS.md`, `harness/templates/PROMPT.template.md`, `harness/templates/HANDOFF.template.md`):** Explicitly mandates recording BOTH initial prompts AND all substantive in-between follow-ups, corrections, `/btw` notes, and refinements verbatim into `operator-words.md`, then moving completed/superseded older entries verbatim into `operator-words-archive/` shards when nearing the `< 15 KB` cap so zero operator words are skipped, trimmed, or summarized.

### Tests

- **`v1.1.6` Regression Assertions (`tests/tools.test.mjs`, `tests/release.test.mjs`):** Adds token and semantics checks for the 9-tool profile, the disabled `git_*` single-writer rationale, the 1-call-per-turn / no-polling / no-standalone-`get_system_info` budget, and initial + in-between verbatim operator-words archival, plus release-note and SemVer tag parity at `v1.1.6`.

## [1.1.5] - 2026-12-12

Full release notes: [`docs/releases/v1.1.5.md`](docs/releases/v1.1.5.md)

### Added

- **Minimal Remote-MCP & Harness-First Offload (`harness/templates/AGENTS.md`, `orchestrator/skills/pc-dev-workspace/SKILL.md`, `orchestrator/workflows/scheduled-wakeup.md`, `docs/how-to/supervise-from-web-ai.md`):** Scopes the Web AI self-hosted Remote MCP bridge to orientation, read-only telemetry, session dispatch/steering/rotation, quick `1-2` image spot-checks, and human-blocker triage, and offloads deep codebase reading, multi-file edits, builds, test loops, planning, external research verification, auditing, cross-checking, and Drive live `code/` sync execution to the local coding harness.
- **Six-Part Drive Layout with Live `code/` and Immutable `snapshots/` (`orchestrator/skills/project-drive-sync/SKILL.md`, `orchestrator/README.md`):** Adds a continuously updated, one-way PC -> Drive `code/` copy (local git stays the single source of truth) beside immutable `snapshots/YYYY-MM-DD-<milestone>` backups, excluding `.git/`, build outputs, `.cache/`, `node_modules/`, and heavy binaries/datasets. `rclone sync`/`rclone copy` are the primary transport; `gws` CLI is fallback only when `rclone` or the remote is unavailable/unconfigured, or for Drive/Docs metadata operations.
- **Drive Freshness Gate (`project-drive-sync`, `scheduled-wakeup.md`, `rotate-sessions-safely.md`, `supervise-from-web-ai.md`):** Enforces checks on scheduled wakeups and pre-rotation audits so `INDEX`, `code/`, and the latest `results/` are compared against local `HEAD` and refreshed before dispatch or rotation.
- **Verbatim Operator Words & Atomic Requirements Commit Gate (`harness/templates/AGENTS.md`, `harness/templates/PROMPT.template.md`, `docs/how-to/`):** Requires every genuine human directive to be recorded verbatim into `docs/reference/requirements/operator-words.md` via `node scripts/agent/record-prompt.mjs` and committed atomically as `docs(requirements): record P<NN> verbatim operator directive` before code edits (or as the turn/milestone's first commit), while keeping that file strictly human-only (`< 15 KB`).
- **Dual-Harness Pairing & `Main Coordinator Session` Hierarchy (`harness/templates/AGENTS.md`, `harness/templates/HANDOFF.template.md`, `orchestrator/skills/`):** Positions OpenCode as planner, external-research verifier, adversarial auditor, and cross-checker alongside Antigravity, enforces single-writer safety via read-only companion lanes or isolated `git worktree` checkouts with `single-harness` / `dual-harness` operator override, and defines one authoritative `Main Coordinator Session` that tracks topology under `Active Sessions & Harness Topology` while every session keeps its own `2-4` parallel explorer/verifier `subagent swarm` and `<= 1` scoped writer per worktree.

### Changed

- **Zero-Magic-Numbers Discipline & Pre-Rotation Gates (`harness/templates/`, `orchestrator/workflows/recovery-playbooks.md`):** Documents that no magic number enters code or tests without documented physical/geometric invariants, calibration, or named specification settings, and adds `## Cross-Cutting Pre-Rotation Gates` covering operator-words commit freshness, Drive `INDEX`/`code/`/`results/` freshness, and Active Sessions topology (no duplicate writers).

## [1.1.4] - 2026-12-12

Full release notes: [`docs/releases/v1.1.4.md`](docs/releases/v1.1.4.md)

### Added

- **External Research, Context7 & Verification Protocol (`harness/templates/AGENTS.md`, `harness/templates/PROMPT.template.md`, `harness/agents/explorer.md`, `harness/adapters/*/explorer.md`, `orchestrator/skills/`):**
  - Codified **Training Data as Hypothesis** (treating model priors as 6–18 months stale), **Mandatory Research Triggers** (unverified third-party APIs/flags/SDKs/hardware behaviors, 1–2 strike anti-guessing / flatline stop, and architectural/dependency choices), and version-pinned lookups against project manifests (`package.json`, `go.mod`, `CMakeLists.txt`, `Cargo.toml`, `pyproject.toml`).
  - Standardized **Tier 1 (`HIGH`) / Tier 2 (`MEDIUM`) / Tier 3 (`LOW`)** confidence tagging, the **4 classic research pitfalls** (Configuration Scope Blindness, Deprecated Features, Negative Claims Without Evidence, Single Source Reliance), the **`RESEARCH_NEEDED` no-search rule** (never fabricating URLs or signatures), and compact explorer return briefs (`Verified Answer`, `Target Version`, `Confidence: HIGH/MEDIUM/LOW`, `Sources`, `Pitfalls / Don't Hand-Roll`).
  - Updated Context7 lookup guidance to `resolve-library-id` -> `query-docs` (replacing legacy `get-library-docs`) with an explicit `ctx7` CLI fallback (`ctx7 library` -> `ctx7 docs`, forbidding `npx --yes`) for subagents lacking MCP server visibility, plus OpenCode v2 setup notes (`opencode plugin add @upstash/context7-opencode` or `mcp.servers` in `opencode.json`) in `orchestrator/skills/opencode-agent/SKILL.md`.
- **OpenCode Explorer Adapter (`harness/adapters/opencode/agents/explorer.md`, `installer/install.mjs`):** Added a read-only (`edit: deny`) OpenCode `explorer` subagent definition installed to `.opencode/agents/explorer.md` on `--harness opencode` and `--harness all`.

## [1.1.3] - 2026-12-12

Full release notes: [`docs/releases/v1.1.3.md`](docs/releases/v1.1.3.md)

### Added

- **Dead-Watcher & Stale-Inbox Telemetry (`inbox-watchdog.mjs`, `harness-config.mjs`):** Exported `inspectWatchLock` and `DEFAULT_STALE_READY_SEC` (`stalePacketWarnSec: 300`), surfaced live `watcher` lock health (`alive`, `pid`, `lockAgeSec`, `heartbeatFresh`) in `collectHealth()` and `--check`, and added `staleReady` alerting (`count`, `maxAgeSec`, `packetIds`, `watcherMissing`) so supervision wakeups detect stalled/dead sessions leaving packets unconsumed.
- **Coupled-Metric Flatline Stop, Fast-Subset Preflight & Anti-Guard-Gaming Verification (`harness/templates/`, `harness/agents/verifier.md`, `harness/adapters/*/verifier.md`, `orchestrator/`):**
  - Updated `PROMPT.template.md` and `HANDOFF.template.md` to track coupled metrics (`primary`, `guardrail`, `runtime`, `utilization`) with round-over-round deltas, stop edits/sweeps after `2` consecutive flatline rounds (`< 2%` movement) or any guardrail regression, and run a `< 2 min` fast-subset + hardware-utilization preflight before `> 10 min` sweeps.
  - Updated all verifier subagent definitions (`harness/agents/verifier.md` and OpenCode / Claude Code / Kilo adapters) plus `recovery-playbooks.md`, `scheduled-wakeup.md`, and `pc-dev-workspace/SKILL.md` to flag guard-gaming (magic heuristics hidden behind named `const`/`constexpr`/config fields or heuristic-mirroring tests), stale `GOAL.md`/`TODO.md` `HEAD` pointers, and dead-watcher `staleReady` alerts.

## [1.1.2] - 2026-12-12

Full release notes: [`docs/releases/v1.1.2.md`](docs/releases/v1.1.2.md)

### Added

- **Prompt-Engineering Hardening in Handoff, Packet & `/goal` Templates (`harness/templates/HANDOFF.template.md`, `harness/templates/PROMPT.template.md`, `harness/adapters/antigravity/antigravity-goal-bootstrap.md`):**
  - Added an explicit **Authority & Ground-Truth Rule** and **Verified Evidence (Raw Command -> Observed Output)** section to `HANDOFF.template.md` so successor sessions treat handoffs strictly as orientation, reload rules verbatim from `operator-words.md` and `AGENTS.md`, and derive every new handoff from raw git/test state rather than summarizing a prior handoff.
  - Added **Failure & Escalation Behavior** (`2`-strike stop, revert broken hunks, write `status: blocked` without archiving) and non-instructional `<context_data>...</context_data>` delimiters to `PROMPT.template.md`.
  - Updated `antigravity-goal-bootstrap.md` with explicit raw-authority re-read, 2-strike failure discipline, and command-backed **Completion Conditions (Name the Evidence)**.

### Fixed

- **Antigravity Rotation Script Hardening (`harness/adapters/antigravity/`, `harness/templates/AGENTS.md`):** Hardened `antigravity-self-rotate.ps1` and `antigravity-self-rotate.sh` to auto-prepend `[/goal](slashCommand;goal) ` by default when omitted (not only when rewriting leading `/goal`), added explicit `-NoGoal` / `--no-goal` opt-out and optional `-ProjectId` / `--project-id` / `-PromptFile` parameters so callers never fall back to raw `CreateConversation` requests, and added the Antigravity rotation rule to `harness/templates/AGENTS.md`.
- **OpenCode v2 CLI Slash-Command & `/goal` Documentation (`orchestrator/skills/opencode-agent/SKILL.md`):** Documented that `opencode run` posts directly to `/api/session/{sessionID}/prompt` without expanding slash commands (and OpenCode v2's `/openapi.json` exposes `session.command` for `.opencode/commands/` but no native `/goal` endpoint), preventing wasted leading `/goal` strings in CLI dispatches.

## [1.1.1] - 2026-12-12

Full release notes: [`docs/releases/v1.1.1.md`](docs/releases/v1.1.1.md)

### Added

- **30-Second Packet Quiescence Queue (`inbox-watchdog.mjs`, `harness-config.mjs`):** Added `minPacketAgeSec` (default `30` seconds, overridable via `--min-age-sec <N>` or bypassed via `--immediate`) with recursive packet-directory scanning (`PROMPT.md` plus companion files such as `refs/`), scratch-file blocking (`*.tmp`, `*.part`, `*.swp`, `~*`, `.writing`), and live `settling` (`readyInSec`) telemetry so newly copied or edited packets are never consumed mid-write.
- **Same-Volume `_handoff/inbox/_staging/` Draft Workspace & Unified `.mjs` CLI (`inbox-watchdog.mjs`, `installer/install.mjs`):** Reserved `_`-prefixed directories (ignored by `scanInbox` / `--wait`), scaffolded `_handoff/inbox/_staging/.gitkeep` and `.gitignore` rules during `agent-overwatch init`, and added `--draft <slug>`, `--send <slug>` (alias `--promote`, atomic `renameSync` with Windows `EPERM`/`EBUSY` retry backoff and `.ready.json` manifest), and `--recall <slug>` for frictionless draft-edit-promote workflows alongside manual copy-paste fallback.

### Changed

- **Gemini Web Recurring 1-Hour (Minimum) Never-Expiring Schedule Default (`orchestrator/skills/`, `orchestrator/workflows/`, `docs/how-to/supervise-from-web-ai.md`):** Documented the **Gemini Web**-specific scheduler constraint—Gemini Web cannot self-chain schedulers from inside a scheduled run and only supports either a single one-time schedule or a never-expiring recurring schedule with a `1`-hour minimum interval—making a recurring `1`-hour never-expiring schedule the default on Gemini Web while keeping shorter intervals available on hosts that support them.

### Fixed

- **Antigravity `/goal` Slash-Command Registration on Session Rotation (`harness/adapters/antigravity/`, `orchestrator/skills/antigravity-agent/SKILL.md`, `docs/how-to/rotate-sessions-safely.md`, `harness/tools/audit-guard.mjs`):** Updated Antigravity self-rotation prompts and templates to emit `[/goal](slashCommand;goal) <Instructions>` instead of plain `/goal <Instructions>` (which Antigravity treats as literal text instead of activating `/goal`), added automatic leading-`/goal` normalization in both `antigravity-self-rotate.ps1` and `antigravity-self-rotate.sh`, and taught `audit-guard.mjs` to skip inline-code link examples and `slashCommand;` targets.

## [1.1.0] - 2026-12-12

Full release notes: [`docs/releases/v1.1.0.md`](docs/releases/v1.1.0.md)

### Changed

- **Standardized Orchestrator Plane on Self-Hosted Remote MCP:** Replaced third-party Desktop Commander references across all four Web Orchestrator skills (`pc-dev-workspace`, `opencode-agent`, `antigravity-agent`, `project-drive-sync`), `orchestrator/README.md`, `orchestrator/workflows/scheduled-wakeup.md`, `docs/how-to/supervise-from-web-ai.md`, `docs/how-to/rotate-sessions-safely.md`, and `README.md` with self-hosted Remote MCP (`custom_mcp__*:get_system_info`, zero monthly call quota, `120s` sync / `900s` background `start_job`, native `git_*` / `edit_file` / `search_files` / `read_image` / `take_screenshot` / `inspect_ui`, and OAuth 2.1 + PKCE S256 with concurrent-refresh grace window).
- **Mandatory Windows PowerShell Backtick-Quoting Safety:** Codified single-quoted literals (`'...' ` / `@'...'@`) for all OpenCode CLI dispatches, Antigravity `CreateConversation` PowerShell calls, and Remote MCP commands containing Markdown inline-code backticks so PowerShell never strips backticks or injects control characters.
- **Native Visual Spot-Checks & `gws` Reliability:** Added `read_image` / `take_screenshot` guidance for rapid 1-2 image local spot-checks alongside `gws drive +upload` for archived full-resolution `results/` bundles, plus Windows `tar.exe -xf` recovery guidance for `@googleworkspace/cli` antivirus extraction rollbacks.

## [1.0.1] - 2026-12-11

Full release notes: [`docs/releases/v1.0.1.md`](docs/releases/v1.0.1.md)

### Added

- **Remote MCP & Windows UTF-8 operational hygiene (`orchestrator/skills/pc-dev-workspace/SKILL.md`, `docs/how-to/supervise-from-web-ai.md`):** Codified workspace-scoped `allowedDirectories` + `fileWriteLineLimit: 1000` setup for zero-prompt `readOnlyHint: true` file inspection, `< 2.5s` consolidated checks and negative-offset `read_process_output` tail polling under the `3000ms` synchronous timeout cap, Windows PowerShell `$PROFILE` UTF-8 + `PYTHONUTF8=1` console/pipe initialization, disk-first context recovery over `4 KiB`-truncated tool history, PowerShell/`winreg` alternatives to blocklisted Windows diagnostic binaries, and stable version-managed CLI resolution.

## [1.0.0] - 2026-12-11

Full release notes: [`docs/releases/v1.0.0.md`](docs/releases/v1.0.0.md)

### Added

- **Two-plane architecture (`orchestrator/` and `harness/`):** Dedicated separation between external Web AI supervision (`orchestrator/skills/`, `orchestrator/workflows/`) and locally installed coding harnesses (`harness/tools/`, `harness/agents/`, `harness/adapters/`, `harness/templates/`).
- **Web AI Orchestrator skills & workflows:** Portable `SKILL.md` manuals for `pc-dev-workspace`, `opencode-agent`, `antigravity-agent`, and `project-drive-sync`, paired with a self-chaining ~5-minute wakeup template (`scheduled-wakeup.md`) and 5-scenario failure/drift recovery playbooks (`recovery-playbooks.md`).
- **Six zero-dependency, harness-agnostic Node `.mjs` CLI tools (`harness/tools/`):**
  - `inbox-watchdog.mjs` — Single-instance PID+heartbeat-locked reactive `_handoff/inbox/` watcher (`--check`, `--wait`, `--stage`, `--write-handoff`) with `0` idle LLM token burn and atomic `.tmp`-to-`PROMPT.md` staging.
  - `query-reqs.mjs` — Five-tier ranked specification search prioritizing Rank-1 verbatim `operator-words.md` directives ahead of requirement tables, reference specs, `GOAL`/`TODO`/`HANDOFF`, and `AGENTS.md`.
  - `code-outline.mjs` — Bounded `start..end` symbol outliner for TypeScript/JavaScript, CSS, C/C++/CUDA, Go, Rust, Python, and CMake, plus `--tokens-check` CSS design-token auditing.
  - `record-prompt.mjs` — Numbered `/goal` provenance (`GP-NN`) and verbatim operator prompt (`P-NN`) recorder with dynamic identity/path redaction, nested-fence escaping, and `< 15 KB` auto-archiving.
  - `audit-guard.mjs` — Pre-commit discipline guard validating `< 15 KB` `operator-words.md`, GFM and HTML links/anchors, machine-local path/identity leaks, UTF-8 / HTML-`alt` / ASCII-pipe `?` encoding corruption, diff artifact rules, and optional CMake gates.
  - `harness-config.mjs` — Portable `.agent-harness.json` loader, symlink/case-safe `isMainModule`, and runtime OS/git identity detector.
- **Cross-harness CLI installer & diagnostics (`agent-overwatch`):** `init`, `doctor`, and `version` (`--version` / `-v`) commands supporting `opencode`, `antigravity`, `claude-code`, `kilo`, `codex`, `generic`, and `all` with timestamped `.temp/agent-overwatch-backups/` protection on `--force`.
- **Thin-Coordinator subagent roles & runtime adapters:** Canonical `explorer` (`2–4` parallel read-only scouts), `implementer` (single-writer slice executor), and `verifier` (`edit: deny` adversarial auditor) specs projected across OpenCode, Claude Code, Kilo, Antigravity, and generic harnesses.
- **Four-quadrant documentation & automated release verification:** Tutorials, how-to guides, reference tables, explanation essays, `scripts/verify-release.mjs` (`100%` CLI/config documentation coverage + SemVer/tag parity), and Linux/Windows Node `20`/`22`/`24` CI + tag-driven GitHub Release workflows.

### Security

- Enforced zero runtime npm dependencies, symlink-overwrite refusal in `install.mjs` and `inbox-watchdog.mjs`, strict `_handoff/inbox/` slug path-containment validation, atomic lockfile updates, and Terms-of-Service-compliant session rotation (`SECURITY.md`).

[Unreleased]: https://github.com/punal100/agent-overwatch/compare/v1.3.4...HEAD
[1.3.4]: https://github.com/punal100/agent-overwatch/releases/tag/v1.3.4
[1.3.3]: https://github.com/punal100/agent-overwatch/releases/tag/v1.3.3
[1.3.2]: https://github.com/punal100/agent-overwatch/releases/tag/v1.3.2
[1.3.1]: https://github.com/punal100/agent-overwatch/releases/tag/v1.3.1
[1.3.0]: https://github.com/punal100/agent-overwatch/releases/tag/v1.3.0
[1.2.0]: https://github.com/punal100/agent-overwatch/releases/tag/v1.2.0
[1.1.8]: https://github.com/punal100/agent-overwatch/releases/tag/v1.1.8
[1.1.7]: https://github.com/punal100/agent-overwatch/releases/tag/v1.1.7
[1.1.6]: https://github.com/punal100/agent-overwatch/releases/tag/v1.1.6
[1.1.5]: https://github.com/punal100/agent-overwatch/releases/tag/v1.1.5
[1.1.4]: https://github.com/punal100/agent-overwatch/releases/tag/v1.1.4
[1.1.3]: https://github.com/punal100/agent-overwatch/releases/tag/v1.1.3
[1.1.2]: https://github.com/punal100/agent-overwatch/releases/tag/v1.1.2
[1.1.1]: https://github.com/punal100/agent-overwatch/releases/tag/v1.1.1
[1.1.0]: https://github.com/punal100/agent-overwatch/releases/tag/v1.1.0
[1.0.1]: https://github.com/punal100/agent-overwatch/releases/tag/v1.0.1
[1.0.0]: https://github.com/punal100/agent-overwatch/releases/tag/v1.0.0
