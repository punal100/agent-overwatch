# Opt-In Profile: Mechanical Repo Gates, CI Wiring & Docs Hygiene (`repo-gates-and-docs`)

Optional project-agnostic profile for repositories enforcing mechanical quality ratchets, strict test-runner/CI parity, continuous scratch budgets, and Diataxis documentation hygiene.

## 1. Shrinking-Allowlist Mechanical Ratchets & 5-Archetype Fitment Audit

- **Dual Empty-Set Enforcement:** Build every debt ratchet (production stubs, unwired runtime hooks, legacy code caps, lint exceptions) to fail closed on BOTH:
  1. `unexpected.length > 0` (any newly introduced violation), AND
  2. `stale.length > 0` (any allowlisted entry already fixed on disk so the allowlist shrinks monotonically to `[]`).
- **5-Archetype Codebase Fitment Audit:** Run skeptical AST/caller-graph and contract-parity checks catching all 5 fitment archetypes behind green unit tests: (1) `Unit-Test-Only Islands` (`0` live non-test callers), (2) `Split-Brain Store vs. Runtime` (persisted state disconnected from live execution), (3) `Manual-CRUD Stubs Masquerading as Live Pipelines`, (4) `Cross-Layer Contract / Unit-Space / Sidecar-Metadata Math Mismatches`, and (5) `Orphaned Unauthenticated Legacy vs. Versioned API Route Splits`.

## 2. Runner Wiring, Launcher Staleness & Secondary-Config CI Parity

- **Zero Unwired Meta-Gates:** Wire every tracked `tests/*` subdirectory and every mechanical ratchet script directly into the project's primary test runner AND active CI triggers (`push` / `pull_request`), eliminating dormant manual-only or `echo`-only CI jobs.
- **Per-File Real Execution:** Verify each test suite executes real assertions end-to-end (zero coarse subdirectory-name loopholes, zero syntax-only proof runners).
- **Source-Mtime Local Launcher Staleness & Secondary-Config Parity:** Build local launchers to compare source and lockfile mtimes against built artifacts and rebuild stale binaries automatically; verify in CI that secondary deployment, container, and installer configs plus deploy-bundle helpers stay in exact parity with primary development defaults.
- **Green Baseline & Pre-Merge Typecheck:** Fix pre-existing red unit tests and remove dependencies on untracked `.cache/` fixtures before declaring CI green; run full typecheck/lint/build checks before every merge.
- **Fresh Receipt Verification:** Require `receipt.headSha === HEAD` on verification receipts and re-run affected suites whenever code changes after an earlier pass.

## 3. Extension-Wide `.cache/` Scratch Hygiene & Leak Scanning

- **Same-Commit Graduation:** Confine `.cache/` strictly to transient scratch; graduate every reusable proof, parity, leak, or regression script into tracked `tests/` in the same commit.
- **Extension-Wide Executable Scratch Gate:** Block all executable script extensions (`.sh`, `.ps1`, `.py`, `.mjs`, `.js`, `.cjs`, `.cmd`) inside scratch or untracked directories minus an immutable shrinking baseline -- closing narrow filename-prefix glob evasion completely -- paired with full-tree scanning for hardcoded local paths, hostnames, LAN IPs, stray git `.bundle` files, and secrets wired into the primary test runner.
- **Worktree & Branch Hygiene:** Prune cleanly merged worktrees and retired branches promptly after merge while keeping active worktrees intact.

## 4. Docs Anti-Entropy & Mandatory `docs/how-to/testing-and-verification/` Suite

- **Mandatory Testing-and-Verification Docs Suite:** Maintain `docs/how-to/testing-and-verification/` with a landing `README.md`, Primary vs Secondary surface split, Operator-Word Verification Methods, an explicit Honesty Boundary table, and a complete script and CI runner inventory kept synchronized on every test or workflow change.
- **Single Archive & Flat Quadrant Navigation:** Keep one consolidated `docs/archive/` tree, organize active docs cleanly by Diataxis quadrant (`tutorials/`, `how-to/`, `reference/`, `explanation/`), delete redundant boilerplate directory-listing stubs, and keep landing `README.md` indexes accurate.
- **Default-Branch-Aware Link & Pointer Parity:** Verify active AND archive internal links (`broken = 0`), resolve the repository's actual default branch cleanly, verify every path referenced from `AGENTS.md` exists on disk, and keep evergreen `docs/research/**` and verbatim `docs/reference/requirements/operator-words*.md` read-only during `/gsd-docs-update`.

## 5. Safety Boundary

Never weaken assertion thresholds, silence failing baseline tests, or exclude broken archive links from parity checks to force a green build.
