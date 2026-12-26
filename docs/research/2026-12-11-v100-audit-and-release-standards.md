# Agent Overwatch v1.0.0 — Full Audit & Release Architecture Brief

- **Date:** 2026-12-11
- **Target Version:** `v1.0.0` (Semantic Versioning 2.0.0)
- **Repository:** `agent-overwatch`

## 1. Release Standards Synthesized

- **Keep a Changelog 1.1.0 & SemVer 2.0.0:** Explicit convention preamble, `## [Unreleased]` staging header, ISO-8601 dated `## [1.0.0] - 2026-12-11` grouped by `### Added` and `### Security`, and clickable bottom compare/tag links.
- **Engine & Creative-Suite Release Structure:** Outcome-first `## Release Highlights`, subsystem-by-subsystem breakdown (`Orchestrator Plane`, `Harness CLI Toolkit`, `Subagents & Runtime Adapters`), explicit `## Safety, Governance & Invariants`, and `## Compatibility & Verification Matrix`.
- **Linux Kernel & Open-Source CLI Provenance:** Clean single-concern root commit history, annotated `v1.0.0` Git tag, `package.json` single-source-of-truth CLI `--version` / `version --json`, `100%` surface documentation coverage gate (`scripts/verify-release.mjs`), and SHA-256 checksummed release tarball (`SHA256SUMS.txt`).

## 2. Adversarial Audit Defects Identified & Fixed for v1.0.0

1. **`inbox-watchdog.mjs` slug path-traversal & hidden-directory bypass:** `/^[A-Za-z0-9._-]+$/` previously accepted `..` (writing `_handoff/PROMPT.md` outside `inbox/`) and `.hidden` (silently skipped by `scanInbox`). Hardened to `/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/`, banned `..`, and verified `path.relative(inboxRoot, packetDir)` containment.
2. **Lockfile truncation race & symlink-overwrite refusal:** `touchWatchLock` now updates `.cache/inbox-watchdog.lock` via atomic temp-file rename (`writeJsonAtomically`), `acquireWatchLock` creates exclusively with `wx`, and both `install.mjs` and `inbox-watchdog.mjs` refuse symbolic-link write destinations via `fs.lstatSync`.
3. **`record-prompt.mjs` fenced-prompt splitting & triple-backtick collision:** `popOldestOperatorEntry` now tracks fenced code blocks line-by-line so recorded prompts containing `##`, `###`, or `---` never split mid-entry during `< 15 KB` archival, and `chooseFence` dynamically widens backtick fences when prompts contain ```` ``` ````.
4. **Strict CLI argument & flag validation across all 6 entrypoints:** `agent-overwatch` and all five `harness/tools/*.mjs` CLIs now reject unknown flags, missing option values, and non-positive numeric parameters with exit code `1` before touching disk, and uniformly support `--repo <dir>`.
5. **`audit-guard.mjs` fence-aware GFM slugs, HTML checks, and public-repo identity exemption:** Skips `#` comments inside fenced code blocks during GFM anchor indexing, validates local `<a href="...">` links and raw `<`/`>` inside HTML `alt` attributes, and exempts the repository's own declared public GitHub/Shields URLs when `git config user.name` matches the GitHub owner handle.
6. **Subagent adapter parity & zero private/local leakage:** Added read-only `explorer.md` projections for Claude Code and Kilo, scrubbed leftover domain-specific defaults (`Modules`, `config/config.example.yaml`, Windows `C:`/`D:` prose), and upgraded GitHub Actions to Node 24 native `actions/checkout@v6` and `actions/setup-node@v6`.
