# Technology Stack

## Runtime & Tooling

- **Repository Runtime:** Node.js `>= 20.0.0` ESM (`.mjs`), zero runtime npm dependencies (`deps=0` in `package.json`), using Node built-in modules (`node:*`) exclusively.
- **Downstream `@opengsd/gsd-core` Runtime:** Global `@opengsd/gsd-core` `v1.26.0` requires Node.js `>= 24.0.0` on developer workstations.
- **OS Parity:** Windows (PowerShell 5.1 / Node), Linux, and macOS (`9/9` CI matrix across Node 20/22/24).
- **Test Runner:** Built-in `node --test` (`npm test`) with deterministic real-disk temp-dir positive controls.

## Key Commands

- **Companion kit build & audit:** `node gsd-companion/scripts/build-and-check.mjs`
- **Unit & integration tests:** `npm test`
- **Documentation & Diataxis audit:** `npm run audit:docs`
- **Package tarball dry-run:** `npm run pack:check`
- **Release integrity verification:** `node scripts/verify-release.mjs --allow-untagged`

## Authoritative Reference

- See [`docs/reference/maintainer-coding-standard.md`](../../docs/reference/maintainer-coding-standard.md) and [`docs/reference/configuration.md`](../../docs/reference/configuration.md).
