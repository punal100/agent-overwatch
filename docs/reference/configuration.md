# Configuration Reference (`.agent-harness.json`)

Every field in `.agent-harness.json` is optional; tools fall back to portable defaults in `harness-config.mjs`. Malformed JSON fails closed with an explicit file-and-reason error message.

| Field | Default | Description |
| --- | --- | --- |
| `cockpit` | `"t3"` | Active cockpit profile (`t3`, `opencode`, `antigravity`, `claude-code`, `kilo`, `codex`, `generic`, or `all`). When `"t3"`, `init`/`adopt`/`upgrade` install only the 13 T3 core helpers (omitting `opencode-ctl.mjs`, `inbox-watchdog.mjs`, and non-T3 adapters unless opted in) and disable legacy wakeup probes by default |
| `t3` | `{ "mode": "mcp" }` | T3 orchestration object. `t3.mode` accepts `"mcp"` (default; healthy MCP-orchestrated status without local CLI shim probes), `"cli"` (probe local `t3` executable), `"auto"` (CLI probe with MCP fallback), or `"disabled"` |
| `verifyHooks` | `[]` | Declarative repo-specific verification commands executed by `overwatch.mjs verify` so downstream repos never patch core `scripts/agent/*.mjs` tools. Each entry is `{ "name", "command", "args"?: string[], "cwd"?: string, "timeoutMs"?: number, "maxBuffer"?: number, "required"?: boolean, "enabled"?: boolean }` (argv-only with `shell: false`, realpath-confined repo-relative `cwd`, 16 MiB default `maxBuffer`; on Windows, `node`/`npm`/`npx` auto-resolve without a shell and custom commands must be native executables rather than `.cmd`/`.bat` shims) |
| `privacyAllow` | `[]` | Declarative allow-list rules for legitimate synthetic/unit-test fixtures (string globs/patterns or `{ "file"?, "pattern"?, "kinds"?, "reason"? }`). Pattern rules match only the matched token (never the whole line) and never waive hard zero-tolerance leaks (secrets, real operator identities, workstation hostnames, `*.t3.codes` URLs, real cloud folder URLs/IDs, or personal model/router flags) |
| `forbiddenHarnessTerms` | `[]` | Optional list of non-empty terms prohibited in repository Markdown docs and tracked file paths (excluding `.agent-harness.json` and `.agent-harness.manifest.json`), enforced by `audit-guard.mjs`, `overwatch.mjs doctor`, and `overwatch.mjs verify` |
| `hardcodeAudit` | `{ "enabled": true, "include": [...], "exclude": [...], "allowPatterns": [] }` | Configuration for Stage 2 of `overwatch.mjs audit`: statically flags suspicious hardcoded local paths, loopback/ephemeral port numbers, raw `setTimeout`/`sleep` literals, and unexplained magic thresholds in governed source directories while allowing named `UPPER_SNAKE_CASE` constants, config defaults, `allowPatterns` regexes, and `// hardcode-allow: <reason>` |
| `diataxisEnforce` | `false` | When `true`, strictly enforces the four Diataxis documentation quadrants (`tutorials/`, `how-to/`, `reference/`, `explanation/`), complete `docs/README.md` indexing, zero empty quadrant dirs, and quadrant-purity checks in `audit-guard.mjs`, `overwatch.mjs doctor`, `overwatch.mjs verify`, `overwatch.mjs audit`, and `scripts/verify-release.mjs` (enabled in `agent-overwatch` itself; opt-in for brownfield repos) |
| `diataxisAllowedExtraDirs` | `["releases", "progress"]` | Top-level subdirectories under `docs/` permitted alongside the four Diataxis quadrants when running `auditDiataxis()` |
| `maxOperatorWordsBytes` | `15360` | Active byte ceiling (`15 KiB`) for `docs/reference/requirements/operator-words.md` before oldest entries auto-archive |
| `archiveHysteresisBytes` | `15360` | Byte trigger for hysteresis archiving; once crossed, oldest entries drain to `archiveWatermarkBytes` instead of stopping a few bytes under the cap |
| `archiveWatermarkBytes` | `10752` | Low watermark (`10.5 KiB`) that hysteresis draining targets, preventing per-prompt archive churn |
| `minSystemFreeGiB` | `25.0` | Minimum free GiB floor. `inbox-watchdog.mjs` raises `disk_low` when the OS drive drops below it, and `doctorOverwatch` fails its `disk-headroom` check when either the OS/system drive or the project repo drive drops below it |
| `minPacketAgeSec` | `30` | Minimum settle time (seconds) a packet must remain unmodified in `_handoff/inbox/` before `inbox-watchdog.mjs` marks it ready (`--min-age-sec` overrides; `--immediate` bypasses) |
| `stalePacketWarnSec` | `300` | Ready-packet age threshold (seconds) after which `inbox-watchdog.mjs --check` flags unconsumed packets in `staleReady` |
| `stagingDraftWarnSec` | `900` | Age threshold (seconds) after which `inbox-watchdog.mjs --check` warns about abandoned `_handoff/inbox/_staging/` drafts |
| `inboxUnreadWarnSec` | `300` | Age threshold (seconds) after which `inbox-watchdog.mjs --check` warns about unread `_handoff/inbox/` packets |
| `permissionDwellSec` | `20` | Minimum age (seconds) a pending permission request must persist before `approve-safe` reports it `blocked` or `overwatch.mjs wakeup` raises `PERMISSION_BLOCKED`; `allow` still replies immediately, `deny` still rejects immediately under `--apply`, and first-sighting timestamps persist in `.cache/permission-dwell.json` |
| `tokenPressureYellow` | `180000` | Absolute token fallback that marks a session `YELLOW` when the context-usage percentage is unavailable |
| `tokenPressureRed` | `220000` | Absolute token fallback that marks a session `RED` when the context-usage percentage is unavailable |
| `agentAgeWarnMin` | `150` | Session age (minutes) that triggers a proactive rotation warning |
| `driveSyncMaxMiB` | `250` | Default payload cap for `drive-code-sync.mjs` (the empty-list guard is never bypassable) |
| `driveSyncWaitSec` | `0` | Default queue wait for the machine-wide drive-sync lock |
| `driveIndexMaxAgeHours` | `24` | Drive `INDEX` staleness threshold used by `overwatch.mjs wakeup` |
| `docScanDirs` | `["docs"]` | Directories walked by `audit-guard.mjs` for Markdown link, leak, and encoding checks |
| `extraSpecDocs` | `[]` | Additional Rank-3 specification Markdown files indexed by `query-reqs.mjs` |
| `standingPureDocs` | `["AGENTS.md", "CLAUDE.md", "GEMINI.md", "docs/reference/requirements/operator-words.md", "docs/reference/requirements/README.md"]` | Standing Markdown files strictly checked against machine-local path and `extraLeakRegexes` leaks |
| `autoIncludeRequirementDocsAsStanding` | `true` | Automatically adds `docs/reference/requirements/**/*.md` to `standingPureDocs` |
| `forbiddenArtifactExts` | `[".onnx", ".pt", ".safetensors", ".db", ".sqlite", ".log", ".mp4", ".mkv", ".avi"]` | File extensions blocked in `git diff` by `audit-guard.mjs` |
| `forbiddenPathRegexes` | `[]` | Additional regex patterns blocked in `git diff` |
| `allowedArtifactExceptions` | `[]` | Explicit relative file paths exempted from `forbiddenArtifactExts` and `forbiddenPathRegexes` |
| `uiTokensFile` | `null` | Optional CSS custom-properties file counted by `code-outline.mjs --tokens-check` |
| `uiScanDirs` | `[]` | Optional UI directories scanned for raw hex colors and sub-floor font sizes |
| `uiCssDiffRegex` | `null` | Optional regex matching CSS paths checked during `audit-guard.mjs --strict-diff` |
| `minUiFontPx` | `12` | Minimum allowed pixel font size in scanned UI directories |
| `cmakeGateScripts` | `[]` | Optional array of `{ "script": "path.cmake", "withSourceDir": false }` run with `--cmake` |
| `extraLeakRegexes` | `[]` | Project-specific regexes prohibited in `standingPureDocs` |
| `t3AutoDetect` | `true` | Allow automatic `where t3` / `which t3` discovery after `--t3-bin`, `AGENT_OVERWATCH_T3_BIN`, and `t3Bin` |
| `t3Bin` | `null` | Optional explicit T3 CLI executable path; Windows `.cmd`/`.bat` shims are refused with `UNSUPPORTED_SHIM` instead of being run through a shell |
| `t3CliTimeoutMs` | `5000` | Bounded per-call timeout for every T3 CLI probe, list, launch, send, read, and interrupt (`T3_TIMEOUT`, exit `4`) |
| `t3StaleThreadMin` | `180` | Minutes without a T3 thread update after which a running thread is counted stale in wakeup telemetry |
| `t3MinVersion` | `"0.1.0"` | Minimum accepted T3 CLI SemVer; older binaries report `DEGRADED` and never fail a read-only wakeup |
| `t3WakeupCritical` | `false` | Promote `T3_THREAD_NEEDS_INPUT`, `T3_THREAD_STALE`, and `T3_DUPLICATE_WRITERS` from `warnings[]` into `critical[]` |
| `t3DefaultWorkspaceStrategy` | `"worktree"` | Launch strategy when `--workspace` is omitted: `worktree`, `root`, or `existing_worktree` (the CLI cannot bind an existing worktree, so that value fails closed) |
| `openCodeTransport` | `"auto"` | OpenCode control transport: `auto` probes HTTP then falls back to `opencode api`, `http` is HTTP only, `cli` is CLI only; an explicit `--url` or `OPENCODE_SERVER_URL` always disables fallback |
| `openCodeProbeTimeoutMs` | `1500` | Bounded HTTP reachability probe used by `openCodeTransport: "auto"` and read-only wakeup before deciding transport |
| `openCodeCliTimeoutMs` | `60000` | Bounded timeout for each `opencode api` subprocess in CLI transport |
| `swarmEnabled` | `false` | Opt-in switch for the swarm overlay; planning remains a deterministic dry run |
| `swarmConcurrencyMode` | `"demand"` | `demand` scales lanes from actual independent work items and host pressure; `bounded` requires an explicit `swarmMinConcurrentSessions` and/or `swarmMaxConcurrentSessions` |
| `swarmMinConcurrentSessions` | `null` | Optional explicit floor; `null` means no artificial floor. A numeric value must be a positive integer `<= swarmMaxConcurrentSessions` when both are set (`SWARM_BOUNDS`) |
| `swarmMaxConcurrentSessions` | `null` | Optional explicit ceiling; `null` means no artificial ceiling. `--max-sessions` adds a per-plan cap on top of this value |
| `swarmRoles` | coordinator `maxConcurrent: 1`; implementer, scout, verifier `maxConcurrent: null` | Lane roster. Each role uses `id`, `kind` (`coordinator`, `implementer`, `scout`, `verifier`), `maxConcurrent` (`null` = demand-scaled, or a positive integer), and `readOnly`. Optional `provider`/`providerID`/`providerInstance` metadata participates in the ToS check |
| `swarmInteractiveOnlyProviders` | `["antigravity"]` | Providers allowed only for one human-paced session. Assigning one to an `implementer`/`scout`/`verifier` lane, or to any role whose `maxConcurrent` is not exactly `1`, fails closed with `SWARM_TOS_VIOLATION` |
| `swarmRequireVerifier` | `true` | Require a verifier gate; the planner emits the verifier lane last and fails closed when no verifier role exists |
| `sessionRotationMaxItems` | `800` | Positive integer `itemCount` threshold for `evaluateSessionHealth()`; when counted session items reach `>= 800`, `sessionHealth.rotationRequired`/`rotationDue` fires the `items` rotation reason |
| `sessionRotationMaxRuns` | `30` | Positive integer `runCount` threshold for `evaluateSessionHealth()`; when completed supervisor runs reach `>= 30`, `sessionHealth.rotationRequired`/`rotationDue` fires the `runs` rotation reason |
| `workerStallWarnMin` | `25` | Positive integer minutes without worker progress before a session is reported stalled |
| `researchStaleWarnMin` | `90` | Positive integer minutes after which an unresolved research request is reported stale |
| `minParallelWorkers` | `2` | Non-negative integer floor used by planning and audits that expect at least one parallel read-only worker alongside the writer |
| `requirementBlockAudit` | `{ "enabled": true, "failOnFindings": false, "scanPaths": [...], "markers": [...] }` | Anti-substitution and silent-block policy for `auditRequirementBlocks()` in `audit-guard.mjs`. `enabled` toggles the scan; `failOnFindings` promotes findings from advisory to a failing result (a `{ "strict": true }` call does the same per invocation); `scanPaths` lists repo-relative directories or `.md` files (`docs/reference/requirements` and `docs/progress/TODO.md` by default) while missing paths are skipped gracefully; `markers` lists the status labels treated as requirement blocks (`BLOCKED`, `PARTIAL`, `STUB`, `DEFERRED`, `SUBSTITUTED`). Raw verbatim operator prose in `operator-words.md` and `operator-words-archive/` is never scanned |

All v1.3.3 rotation, stall, and requirement-block keys are validated fail-closed: `sessionRotationMaxItems`, `sessionRotationMaxRuns`, `workerStallWarnMin`, and `researchStaleWarnMin` must be positive integers, `minParallelWorkers` must be a non-negative integer, and `requirementBlockAudit` must supply boolean `enabled`/`failOnFindings`, a `scanPaths` string array, and a non-empty `markers` string array. `loadHarnessConfig`, `upgrade`'s non-destructive merge, and `init`/`adopt`/`upgrade` planning deep-merge a partial `requirementBlockAudit` object over the defaults instead of discarding sibling keys.

All v1.3.0, v1.3.1, and v1.3.2 keys are validated fail-closed by `loadHarnessConfig` and the exported `validateHarnessConfig`: invalid types, enums, hook schemas, regex patterns, role rosters, and numeric bounds throw a `HarnessConfigError` with an explicit code before any tool acts. Unknown keys remain tolerated at load time so existing project files keep working, while `overwatch.mjs doctor` (`config-keys`) and `overwatch.mjs audit --stage invariants` (`unknown-config-keys`) flag unknown keys with closest-match typo suggestions as `WARN` (`FAIL` under `--strict`). `SWARM_TOS_VIOLATION` and `SWARM_BOUNDS` exit `2`.

Installed repositories also maintain a deterministic LF-normalized SHA-256 core tool manifest in `.agent-harness.manifest.json` so `overwatch.mjs upgrade` can update unmodified core scripts cleanly while protecting locally modified scripts unless `--force` is passed.

The privacy scanner additionally flags machine paths, home-directory identities, hostnames, RFC1918/link-local addresses, UNC shares, WSL user paths, real cloud folder IDs, and credential-shaped tokens across **every git-tracked text file**, so a project does not need to enumerate them in `extraLeakRegexes`.

Precedence: CLI flags override `.agent-harness.json`, which overrides `DEFAULT_HARNESS_CONFIG`. The machine-wide sync lock and the per-worktree spawn lock always live under the OS temp directory and are never configured per repository.
