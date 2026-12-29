# audit-test-cache — Audit .cache/ Scripts, Test Suites & CI Wiring

**When to use:** Auditing untracked `.cache/` scripts vs tracked `tests/`, verifying per-file real execution, full-suite coverage breadth, zero skipped regressions, ephemeral ports, and active CI wiring (edit Line 2).

```text
@LocalPC @supervising-cockpit
Scope: [CACHE_AND_TESTS_OR_SUBDIR]

Assume the locked project and follow `supervising-cockpit` (`references/routing-and-gates.md`). Audit test integrity, `.cache/` scratch hygiene, and CI wiring across Line-2 Scope.

Run 1 compound read-only check verifying:
1. **`.cache/` Graduation & Executable Scratch:** List any executable scripts (`.sh`, `.ps1`, `.py`, `.mjs`, `.js`, `.cjs`, `.cmd`) in `.cache/` or untracked dirs that belong graduated into tracked `tests/`.
2. **Runner & CI Wiring:** Confirm every tracked `tests/*` suite and mechanical quality gate runs real per-file assertions inside BOTH the primary test runner AND active CI triggers (`push`, `pull_request`) using ephemeral test ports.
3. **Coverage & Allowlists:** Verify `executed_specs / total_specs`, flag `t.skip`/`.skip` hiding regressions, confirm monotonic allowlists check both `unexpected` and `stale`, and verify testing docs match suites.

Open with `Verified against:` (checked paths, runner/CI configs, short `HEAD` SHA), listing concrete gaps before wins and recommending exact GSD fixes.

Done when: all test, `.cache/`, and CI wiring gaps appear with concrete remediation steps under `Verified against:`.
```
