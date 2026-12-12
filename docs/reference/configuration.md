# Configuration Reference (`.agent-harness.json`)

Every field in `.agent-harness.json` is optional; tools fall back to portable defaults in `harness-config.mjs`. Malformed JSON fails closed with an explicit file-and-reason error message.

| Field | Default | Description |
| --- | --- | --- |
| `maxOperatorWordsBytes` | `14800` | Active byte ceiling for `docs/reference/requirements/operator-words.md` before oldest entries auto-archive |
| `minSystemFreeGiB` | `25.0` | Minimum free GiB on the OS drive before `inbox-watchdog.mjs` raises `disk_low` |
| `minPacketAgeSec` | `30` | Minimum settle time (seconds) a packet must remain unmodified in `_handoff/inbox/` before `inbox-watchdog.mjs` marks it ready (`--min-age-sec` overrides; `--immediate` bypasses) |
| `stalePacketWarnSec` | `300` | Ready-packet age threshold (seconds) after which `inbox-watchdog.mjs --check` flags unconsumed packets in `staleReady` (and sets `staleReady.watcherMissing: true` when no live `--wait` watcher holds `.cache/inbox-watchdog.lock`) |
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
