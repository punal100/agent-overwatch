# Opt-In Profile: Mechanical Repo Gates, CI Wiring & Docs Hygiene (`repo-gates-and-docs`)

Optional project-agnostic profile for repositories enforcing mechanical quality gates, strict test-runner and CI parity, continuous scratch hygiene, and documentation integrity.

## 1. Monotonic Allowlist Checks & Live Wiring Audits

- **Dual Empty-Set Enforcement:** Build every debt allowlist check (production stubs, unwired hooks, legacy code caps, lint exceptions) to fail closed on BOTH:
  1. `unexpected.length > 0` (any newly introduced violation), AND
  2. `stale.length > 0` (any allowlisted entry already fixed on disk so the allowlist shrinks monotonically to `[]`).
- **Live Wiring & Contract Audit:** Run skeptical caller-graph and contract-parity checks catching 5 failure patterns behind green unit tests:
  1. Unreferenced runtime modules (`0` live non-test callers).
  2. Persisted config/store disconnected from live execution across restart.
  3. Stub endpoints returning hardcoded or manually seeded rows instead of running live pipelines.
  4. Cross-layer schema, unit, coordinate-space, or sidecar-metadata mismatches.
  5. Unauthenticated legacy routes mounted alongside versioned APIs.

## 2. Runner Wiring, Launcher Freshness & Secondary-Config CI Parity

- **Wire Every Gate Into Runners & CI:** Wire every tracked `tests/*` subdirectory and mechanical quality check into the primary test runner AND active CI triggers (`push` and `pull_request`).
- **Per-File Real Execution:** Verify each suite executes real assertions end-to-end rather than coarse directory checks or syntax-only stubs.
- **Source-Mtime Launcher Checks & Secondary-Config Parity:** Compare source and lockfile mtimes against built artifacts inside local launchers to rebuild stale binaries automatically; verify in CI that secondary deployment, container, and installer configs plus deploy helpers stay in parity with primary defaults.
- **Green Baseline & Pre-Merge Typecheck:** Fix pre-existing red unit tests and remove untracked `.cache/` fixture dependencies before declaring CI green; run full typecheck, lint, and build before every merge.
- **Exact-`HEAD` Receipts:** Require `receipt.headSha === HEAD` on verification receipts and re-run affected suites after any subsequent edit.

## 3. Scratch Hygiene & Leak Scanning

- **Same-Commit Graduation:** Keep `.cache/` strictly for transient scratch; graduate every reusable proof, parity, leak, or regression script into tracked `tests/` in the same commit.
- **Extension-Wide Executable Scratch Guard:** Check all executable script extensions (`.sh`, `.ps1`, `.py`, `.mjs`, `.js`, `.cjs`, `.cmd`) in scratch directories against an immutable monotonic baseline, paired with full-tree scanning for hardcoded local paths, hostnames, LAN IPs, stray `.bundle` files, and secrets wired into the primary test runner.
- **Worktree & Branch Hygiene:** Prune merged worktrees and retired branches promptly while leaving active worktrees intact.

## 4. Docs Integrity & `docs/how-to/testing-and-verification/`

- **Synchronized Testing Docs:** Maintain `docs/how-to/testing-and-verification/` (`README.md`, primary vs secondary surface map, operator-word verification methods, honesty boundary, and complete script/CI inventory) synchronized with tracked suites.
- **Clean Archive & Link Parity:** Keep one consolidated `docs/archive/` tree, organize active docs cleanly (`tutorials/`, `how-to/`, `reference/`, `explanation/`), verify active AND archive links (`broken = 0`), verify all paths referenced in `AGENTS.md` exist on disk, and keep `docs/research/**` and verbatim `docs/reference/requirements/operator-words*.md` read-only during `/gsd-docs-update`.

## 5. Safety Boundary

Never weaken assertion thresholds, silence failing baseline tests, or exclude broken archive links from parity checks to force a green build.
