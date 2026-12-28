# test-cache-audit — Test Suite, .cache/ Graduation & Runner Wiring Audit

**When to use:** Auditing `.cache/` scratch scripts vs tracked `tests/`, enforcing per-file executable wiring in primary test runners and CI, checking meta-gates, green baselines, shrinking-allowlist ratchets, and continuous scratch/leak hygiene (edit only Line 2).

```text
@gsd-t3-cockpit @drive-research-sync
Scope: [CACHE_AND_TESTS_OR_SUBDIR]

Assume the active locked project (`AGENTS.md`, `.agents/local/checklist.md`, `.planning/workstreams/`). Audit test integrity, `.cache/` graduation, runner/CI wiring, and mechanical ratchets across the Line-2 scope; present the audit findings and hold edits until approved via `approve-exec` (or dispatch native `@opengsd/gsd-core` gap plans if explicitly authorized).

Audit Steps:
1. **Inventory `.cache/` scratch & extension-wide hygiene:** Run 1-2 batched read-only checks (`run_command`, `<= 20`-line summaries) inspecting `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.agents/local/checklist.md`, and `state.validate --strict` (`valid === true && scope === "complete"`). Scan `.cache/` and non-`tests/` directories for ungraduated test, proof, parity, leak, or audit scripts; verify an extension-wide scratch-hygiene gate blocks ALL executable script extensions (`.sh`, `.ps1`, `.py`, `.mjs`, `.js`, `.cjs`, `.cmd`) minus an immutable shrinking baseline (eliminating narrow filename-prefix glob evasion); scan tracked trees for hardcoded local paths, hostnames, LAN IPs, stray git `.bundle` files, and secrets.
2. **Audit per-file executable runner & CI wiring:** Inspect tracked `tests/` (`tests/e2e/`, `tests/ui-e2e/`, `tests/integration/`, unit suites) and active CI workflows (`push`/`pull_request` triggers) to verify:
   - **Per-file real execution:** Every tracked test file runs real assertions end-to-end in the primary test runner and CI (eliminating coarse subdir-only loopholes, syntax-only proof checks, and test-only closure-injection shortcuts).
   - **Zero unwired meta-gates:** Every lint, parity, docs, link, and ratchet gate runs in primary runners and active CI (zero dormant manual-only or `echo`-only CI steps).
   - **Green baseline & zero untracked fixture dependencies:** Flag any known-RED baseline tests or tests depending on untracked `.cache/` fixtures, plus missing `fails_when` (`check verify-failure-directions`) or Nyquist `/gsd-validate-phase` gaps.
   - **Shrinking-allowlist ratchets:** Confirm debt ratchets enforce BOTH `unexpected === []` AND `stale === []` so allowlists shrink monotonically to zero.
3. **Classify every finding:** Assign `Graduate to tracked tests/` | `Wire per-file into runner & CI` | `Wire meta-gate into CI` | `Fix RED baseline / .cache fixture / weak oracle` | `Add shrinking-allowlist ratchet` | `One-off scratch (hold delete)`, mapped to owning `/gsd-workstreams` and GSD tier (`/gsd-fast`, `/gsd-quick --discuss`, or `/gsd-plan-phase --gaps`). Hold edits, deletes, `git push`, and merges until approved.

Open your reply with `Verified against:` listing checked paths, runner/CI configs, `.cache/` vs `tests/` counts, and short HEAD SHA, then deliver the gaps-first classification table and recommended next action (`approve-exec`).

Done when: `.cache/` graduation, per-file runner/CI wiring, meta-gate wiring, RED baselines, `fails_when`, shrinking-allowlist ratchets, and continuous scratch/leak scans are audited with holds intact under `Verified against:`.
```
