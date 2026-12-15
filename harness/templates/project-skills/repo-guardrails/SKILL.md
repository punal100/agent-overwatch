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

Record the deterministic commands every worker and verifier runs before claiming completion. Keep commands copy-pasteable and argv-only where possible.

- Install or sync dependencies: `<command>`
- Targeted tests: `<command>`
- Full test suite: `<command>`
- Lint, typecheck, or build: `<command>`
- Repository guard gate: `node scripts/agent/overwatch.mjs verify --repo .`
- Security or privacy scan: `<command>`

## Maintenance

- Update this skill in the same commit whenever frozen paths, cache rules, forbidden copy, or guard commands change.
- Keep the description trigger-focused, use imperative voice, and remove stale placeholders instead of leaving commented examples.
- Reference project rules from `AGENTS.md` rather than duplicating them here; keep this skill focused on repository-specific invariants.
