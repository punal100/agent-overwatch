## Summary

- What changed and why:

## Verification

- [ ] Reviewed and followed [`docs/reference/maintainer-coding-standard.md`](../docs/reference/maintainer-coding-standard.md) (including the `vX.Y.Z` release checklist when bumping versions)
- [ ] `node gsd-companion/scripts/build-and-check.mjs` reports `0` findings (and `gsd-companion/` <-> `agent-harness/` SHA-256 parity holds when companion files changed)
- [ ] `npm test` passes
- [ ] `npm run audit:docs` reports `broken=0, leaks=0, encoding=0, diataxisErrors=0`
- [ ] `npm run release:check` reports `coverage=100%, deps=0, ascii-mjs=true`
- [ ] `npm run pack:check` succeeds
