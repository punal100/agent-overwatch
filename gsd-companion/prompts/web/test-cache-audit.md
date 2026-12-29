# test-cache-audit — Test Suite, .cache/ Graduation & Runner Wiring Audit

**When to use:** Auditing `.cache/` scratch scripts vs tracked `tests/`, enforcing per-file executable wiring, Full-Suite Coverage Breadth, zero silent `t.skip`/`.skip`, ephemeral test ports, meta-gates, green baselines, and shrinking-allowlist ratchets (edit only Line 2).

```text
@gsd-t3-cockpit @drive-research-sync
Scope: [CACHE_AND_TESTS_OR_SUBDIR]

Assume the active locked project (`AGENTS.md`, `.planning/STATE.md`, standing `.agents/local/checklist.md`, `.planning/workstreams/`). Audit test integrity, `.cache/` graduation, runner/CI wiring, Full-Suite Coverage Breadth, and ratchets across Line-2 scope; present findings and hold edits until approved via `approve-exec`.

Audit Steps:
1. **Inventory `.cache/` scratch & extension-wide hygiene:** Run 1-2 compound read-only checks (`run_command`, `<= 20`-line summaries): `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, standing `.agents/local/checklist.md`, and `state.validate --strict` (`valid === true && scope === "complete"`). Scan `.cache/` and non-`tests/` dirs for ungraduated test, proof, parity, leak, or audit scripts; verify an extension-wide scratch gate blocks ALL executable script extensions (`.sh`, `.ps1`, `.py`, `.mjs`, `.js`, `.cjs`, `.cmd`) minus an immutable shrinking baseline (closing prefix-glob evasion); scan tracked trees for hardcoded local paths, hostnames, LAN IPs, stray git `.bundle` files, and secrets.
2. **Audit per-file runner, Full-Suite Breadth & CI wiring:** Inspect tracked `tests/` (`tests/e2e/`, `tests/ui-e2e/`, `tests/integration/`, unit suites) and active CI workflows (`push`/`pull_request`) to verify:
   - **Per-file execution & Full-Suite Coverage Breadth:** Every tracked test file runs real assertions end-to-end in primary runner and CI on ephemeral per-run ports (zero coarse subdir loopholes, syntax-only checks, fixed-port `EADDRINUSE`, or closure shortcuts), reporting `executed_specs / total_specs` & `tested_scenarios / declared_scenarios`.
   - **Zero silent test-skipping diff guard:** Flag newly added `t.skip` / `.skip` markers on regression or E2E suites (route non-local checks to `EXTERNAL`).
   - **Zero unwired meta-gates:** Every lint, parity, docs, link, and ratchet gate runs in primary runners and active CI (zero dormant manual-only or `echo`-only jobs).
   - **Green baseline & authentic fixtures:** Flag known-RED tests, untracked `.cache/` fixture deps, cross-scenario/frozen fixture substitutions, missing `fails_when` (`check verify-failure-directions N --raw`), or Nyquist `/gsd-validate-phase` gaps.
   - **Shrinking-allowlist ratchets:** Confirm dual `unexpected === []` AND `stale === []` enforcement.
3. **Classify every finding:** Assign `Graduate to tracked tests/` | `Wire per-file into runner & CI` | `Wire meta-gate into CI` | `Fix RED baseline / .cache fixture / silent skip / weak oracle` | `Add shrinking-allowlist ratchet` | `One-off scratch (hold delete)`, mapped to `/gsd-workstreams` and GSD tier (`/gsd-fast`, `/gsd-quick --discuss --validate`, or `--gaps`/`--gaps-only`). Hold edits, deletes, `git push`, and merges.

Open your reply with `Verified against:` listing checked paths, runner/CI configs, `.cache/` vs `tests/` counts, breadth ratios, and short HEAD SHA, then present the gaps-first table and `approve-exec` next step.

Done when: `.cache/` graduation, per-file runner/CI wiring, Full-Suite Breadth, zero silent `t.skip`/`.skip`, meta-gates, RED baselines, `fails_when`, ratchets, and scratch/leak scans are audited with holds intact under `Verified against:`.
```
