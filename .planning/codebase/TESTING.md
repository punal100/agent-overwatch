# Testing & Verification

## Mandatory 5-Command Pre-Commit Gate

Run every command from the repository root and require exit `0` with `0` failures, `0` broken links, `0` privacy leaks, and `0` encoding corruptions:

1. `node gsd-companion/scripts/build-and-check.mjs` -- Compiles `gsd-companion/prompts/ALL-WEB-PROMPTS.md` and `ALL-T3-GOALS.md` and runs all `25` deterministic de-Goodharted companion kit schema, byte/line/single-line, gerund naming, and hygiene checks (`25/25 = 0, PASS`).
2. `npm test` -- Runs all `node --test` suites across installer, harness tools, properties, release invariants, legacy version contracts, companion kit parity, Track 0-14 positive-control temp-dir tests, and `tests/v162-blind-eval.test.mjs` (`scripts/blind-eval-t3.mjs` zero-LLM blind eval grader tests).
3. `npm run audit:docs` -- Executes `harness/tools/audit-guard.mjs` covering Diataxis quadrant compliance, broken links, encoding hygiene, privacy scanning, and prompt hygiene.
4. `npm run pack:check` -- Runs `npm pack --dry-run` confirming `.planning/`, `docs/research/`, and stray `.tgz` artifacts stay excluded from the npm tarball.
5. `node scripts/verify-release.mjs --allow-untagged` -- Verifies SemVer metadata, `deps=0`, `100%` CLI/config documentation coverage, full-tree ASCII/LF/JSON/EditorConfig hygiene (`walkHygiene`), Diataxis compliance, and tracked-file privacy scan.

## Independent Verification Gates

- Every implementation slice requires deterministic positive-control tests on real temp directories/git repos and real-disk before/after performance measurements for runtime or compute changes; major companion skill/prompt releases also verify against real blind sessions via `scripts/blind-eval-t3.mjs` (`--live-t3`) and its zero-LLM test suite `tests/v162-blind-eval.test.mjs`.
- Independent read-only verifiers (`edit: deny`) enforce the Omission Audit, Wiring & Default-Path Check, and Fresh-Artifact Check before commit.
- Native GSD host-repo state checks: `gsd-tools query state.validate --strict` (`valid: true`, `scope: "complete"`) and `gsd-tools validate health`.
