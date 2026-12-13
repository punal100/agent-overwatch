# Configuration Reference (`.agent-harness.json`)

Every field in `.agent-harness.json` is optional; tools fall back to portable defaults in `harness-config.mjs`. Malformed JSON fails closed with an explicit file-and-reason error message.

| Field | Default | Description |
| --- | --- | --- |
| `maxOperatorWordsBytes` | `15360` | Active byte ceiling (`15 KiB`) for `docs/reference/requirements/operator-words.md` before oldest entries auto-archive |
| `archiveHysteresisBytes` | `15360` | Byte trigger for hysteresis archiving; once crossed, oldest entries drain to `archiveWatermarkBytes` instead of stopping a few bytes under the cap |
| `archiveWatermarkBytes` | `10752` | Low watermark (`10.5 KiB`) that hysteresis draining targets, preventing per-prompt archive churn |
| `minSystemFreeGiB` | `25.0` | Minimum free GiB on the OS drive before `inbox-watchdog.mjs` raises `disk_low` |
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

The privacy scanner additionally flags machine paths, home-directory identities, hostnames, RFC1918/link-local addresses, UNC shares, WSL user paths, real cloud folder IDs, and credential-shaped tokens across **every git-tracked text file**, so a project does not need to enumerate them in `extraLeakRegexes`.

Precedence: CLI flags override `.agent-harness.json`, which overrides `DEFAULT_HARNESS_CONFIG`. The machine-wide sync lock and the per-worktree spawn lock always live under the OS temp directory and are never configured per repository.
