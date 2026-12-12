# CLI Tools Reference

All tools use Node.js `>= 20.0.0` standard library modules (`0` external npm dependencies) and reject unknown flags with exit code `1` before modifying files.

## `agent-overwatch` (`bin/agent-overwatch.mjs`)

- `agent-overwatch init [--target <dir>] [--harness opencode|antigravity|claude-code|kilo|codex|generic|all] [--with-docs] [--force]` — Installs `scripts/agent/*.mjs`, `_handoff/`, `.agent-harness.json`, `AGENTS.md`, and the selected runtime adapter. Refuses to overwrite symbolic-link targets; when `--force` overwrites existing non-tool config files, timestamped backups are saved under `.temp/agent-overwatch-backups/<timestamp>/`.
- `agent-overwatch doctor [--target <dir>] [--min-free-gib <N>]` — Validates installed tools, `_handoff/` structure, system-drive headroom, and `audit-guard.mjs` health (exits `0` when healthy, `1` otherwise; `status` is accepted as an alias).
- `agent-overwatch version [--json]` (or `agent-overwatch --version` / `-v`) — Prints the single-source-of-truth SemVer version from `package.json` (or structured JSON with `--json`).

## Installed Repository Helpers (`scripts/agent/*.mjs`)

- **`inbox-watchdog.mjs`:**
  - `--check [--min-age-sec 30] [--repo <dir>] [--min-free-gib <N>]` — Instant JSON snapshot of ready `_handoff/inbox/*/PROMPT.md` packets, `settling` packets still inside the quiescence window (with `readyInSec`), `staged` drafts in `_handoff/inbox/_staging/`, live watcher lock telemetry (`watcher.alive`, `pid`, `lockAgeSec`), stale unconsumed ready-packet alerts (`staleReady.count`, `staleReady.watcherMissing` using `stalePacketWarnSec`), and disk/git health.
  - `--wait [--timeout-sec 1800] [--poll-ms 2500] [--min-age-sec 30] [--replace] [--repo <dir>] [--min-free-gib <N>]` — Acquires `.cache/inbox-watchdog.lock` atomically (with heartbeat freshness and `SIGINT`/`SIGTERM` cleanup), ignores `_`- and `.`-prefixed folders (including `_staging/`), holds packets until no file in the packet directory has changed for `minPacketAgeSec` (`30s` default) and zero scratch files (`*.tmp`, `*.part`, `*.swp`) remain, and prints a JSON wakeup event on packet readiness, low system disk, or heartbeat timeout.
  - `--draft <slug> (--text <str> | --from <file> | stdin) [--repo <dir>]` — Preferred first step: validates `<slug>` containment and atomically writes `_handoff/inbox/_staging/<slug>/PROMPT.md` where users, scripts, or Web AI sessions can iterate and attach `refs/` files with zero risk of premature cron pickup.
  - `--send <slug> [--immediate] [--min-age-sec 30] [--repo <dir>]` (alias `--promote`) — Preferred handoff step: validates non-empty `PROMPT.md`, zero temporary files, and zero symlinks inside `_handoff/inbox/_staging/<slug>/`, writes `.ready.json`, and atomically promotes the folder into `_handoff/inbox/<slug>/` with Windows `EPERM`/`EBUSY` retry backoff. Honors the `30s` settle queue by default (giving a `--recall` undo window) unless `--immediate` is supplied.
  - `--recall <slug> [--repo <dir>]` — Atomically moves an unconsumed packet from `_handoff/inbox/<slug>/` back into `_handoff/inbox/_staging/<slug>/` (removing `.ready.json`) during the settle window.
  - `--stage <slug> (--text <str> | --from <file> | stdin) [--immediate] [--min-age-sec 30] [--repo <dir>]` — Validates `<slug>` containment inside `_handoff/inbox/` (rejecting `..`, leading dots, and symlinks) and atomically writes `_handoff/inbox/<slug>/PROMPT.md` directly (subject to the `30s` settle gate unless `--immediate` or `--min-age-sec 0` is set).
  - `--write-handoff [--max-lines 60] (--text <str> | --from <file> | stdin) [--repo <dir>]` — Atomically writes and line-caps `_handoff/HANDOFF.md`.
- **`query-reqs.mjs [--limit N] [--archive] [--json] [--repo <dir>] <terms...>`** — Ranked requirement search across Rank 1 `operator-words.md` through Rank 5 `AGENTS.md` (and Rank 6 `operator-words-archive/` with `--archive`).
- **`code-outline.mjs [--repo <dir>] (<file> | --tokens-check [--strict])`** — Symbol `start..end` line outliner (TS/JS, CSS, C/C++/CUDA, Go, Rust, Python, CMake) and CSS UI token auditor.
- **`record-prompt.mjs --kind <operator|goal> [--title <t>] [--date <UTC>] [--max-bytes <N>] [--repo <dir>] [--dry-run] (--text <str> | --file <f> | stdin)`** — Records `P-NN` / `GP-NN` prompts with dynamic identity/path redaction, nested-fence escaping, and `< 15 KB` auto-archiving.
- **`audit-guard.mjs [--repo <dir>] [--staged] [--strict-diff] [--cmake]`** — Verifies `< 15 KB` `operator-words.md`, fence-aware GFM and HTML links/anchors, dynamic path/identity leaks, UTF-8 / HTML-`alt` / `?` encoding integrity, diff artifacts, and optional CMake gates.
- **`harness-config.mjs`** — Shared pure-ESM configuration loader (`loadHarnessConfig`), case/symlink-safe `isMainModule`, and runtime OS/git identity detector (`detectOperatorIdentities`) imported by all repository helpers.

## Release & Coverage Gate (`scripts/verify-release.mjs`)

- `node scripts/verify-release.mjs [--tag vX.Y.Z] [--repo <dir>]` (`npm run release:check`) — Validates SemVer `package.json` version, zero runtime dependencies, `CHANGELOG.md` Keep a Changelog format and compare links, `docs/releases/vX.Y.Z.md` sections, Git tag parity, pure 7-bit ASCII `.mjs` sources, and `100%` CLI/configuration documentation coverage.
