---
name: repo-guardrails
description: Use when editing or verifying this repository so every change respects its frozen files, build-cache policy, forbidden UI copy, and guard commands.
---
# Repository Guardrails

Replace each `<placeholder>` with repository-specific facts, remove sections that do not apply, and keep this file lean (`<= 90` lines and `<= 4 KB`). This is the single source of truth for project guardrails shared by every worker and verifier.

## Frozen Files

List paths, directories, or globs that must not change without explicit operator approval, plus the approved edit path when one exists.

- Frozen paths: `<path-or-glob>`, `<path-or-glob>`
- Approved change path: `<process or owner approval>`
- Protected generated outputs: `<generated/files or directories>`
- Revert rule: `git checkout -- <path>` before re-running verification after an out-of-scope edit

## Build Cache & Remote Offload

Record required cache environment variables, local cache exclusions, and when heavy artifacts must be offloaded instead of committed.

- Required environment variables: `<ENV_VAR=value>`, `<ENV_VAR=value>`
- Cache directories to keep untracked: `<cache/dir>`, `<build/dir>`
- Remote offload trigger: `<artifact type or size threshold>`
- Offload command: `<command>`
- Rule: never commit local caches, toolchain state, or large build artifacts

## Forbidden UI Copy

List wording, placeholder text, brand strings, or claims that must never ship in user-visible UI, docs, or error messages.

- Forbidden strings or patterns: `<term>`, `<term>`, `<term>`
- Required product terminology: `<term>`
- Copy review location: `<source file or content guide>`
- Rule: update this list when terminology or compliance requirements change

## Repo-Specific Guard Commands

Keep the routine inner-loop gate fast (`< 5s` per commit/merge) and move heavy gates to explicit milestone/release runs.

- Install or sync dependencies: `<command>`
- Inner-loop targeted tests (touched modules only): `<command>`
- Privacy scan: `<command>`
- Fresh-artifact check (content-anchored): `node scripts/agent/overwatch.mjs fresh-artifact --repo . --artifact <path> --json`
- Lint, typecheck, or build when touched: `<command>`
- Fast-ship verifier note: per-branch read-only verifiers are skipped on <=5 files, doc/comment-only, conflict syncs, and R2+ fixups; merge on green compiled/targeted tests. A single task-first L3 review runs only at milestone/release/UI and blocks only on functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts.
- Milestone/release only (never per-commit blockers): full test suite `<command>`, repository guard gate `node scripts/agent/overwatch.mjs verify --repo .`, `audit --strict`, `doctor --redact-paths --strict`, `<extra heavy check>`.

## Integration & Artifact Hygiene

- Cap parallel feature worktrees at `<=3` disjoint vertical slices; assign single-owner hotspot config files (`package.json`, build configs, schemas) to one slice.
- Land dependency-ordered sequential merges and keep frontend/backend remote build locks separate when separate frontend/backend or multiple remote build queues exist. Clean `.cache/briefs/` after use.
- Prove fresh artifacts with tracked-source mtime <= binary mtime via `git ls-files` (excluding generated build manifests) AND `.cache/build-stamp.json` storing the git-tracked input tree/dirty hash AND artifact SHA-256; never walk gitignored paths or stamp only HEAD SHA.

## Maintenance

- Update this skill in the same commit whenever frozen paths, cache rules, forbidden copy, or guard commands change.
- Keep the description trigger-focused, use imperative voice, and remove stale placeholders instead of leaving commented examples.
- Reference project rules from `AGENTS.md` rather than duplicating them here; keep this skill focused on repository-specific invariants.
