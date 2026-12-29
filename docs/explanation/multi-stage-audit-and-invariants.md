# Multi-Stage Adversarial Audits, Formal Invariants, Performance & Diataxis

Agent Overwatch `v1.3.2` elevates repository governance from single-pass lint checks to an **always-on skeptical dual-plane discipline** backed by four composable audit stages, deterministic zero-dependency property-based tests, profiled performance optimization, guideline-backed CLI/UI ergonomics, and strict Diataxis documentation structure.

## Why Always-On Skepticism Matters Across Both Planes

Autonomous engineering breaks down when either plane accepts unverified assumptions:

- **Memory drift:** Model training data is routinely 6-18 months behind installed CLI versions, SDK flags, and OS quirks. Treating memory as a hypothesis and checking Context7, official primary docs, research papers, and developer forums/issues prevents shipping outdated or broken workarounds.
- **Self-grading blindness:** An implementing session that validates its own diff naturally overlooks edge cases (such as Windows symlink ancestors, minified JSON lines, trailing regex word boundaries, or vacuous assertions that pass even when the code under test is broken).
- **Pre-merge read-only audit gate:** Keeping all edits in an isolated feature worktree and running an independent read-only adversarial audit (`edit: deny`) before landing onto `main` or tagging catches regressions while they are cheap to fix.

## The Four-Stage Adversarial Audit (`overwatch.mjs audit`)

Running `node scripts/agent/overwatch.mjs audit --repo .` (or `agent-overwatch audit --repo .`) executes four focused stages with per-stage pass/warn/fail verdicts and millisecond timings:

1. **Stage 1 - Bug, Hygiene & Privacy Scan (`--stage privacy`):** Runs `audit-guard` (broken Markdown/HTML links, UTF-8/`?`/mojibake corruption, `15 KiB` `operator-words.md` cap, AI-packet guard, `forbiddenHarnessTerms`), tracked-tree `privacy-scan`, `.agent-harness.manifest.json` SHA-256 + symlink/containment verification, and `AGENTS.md` managed-block marker validation using a single shared tracked-file inventory.
2. **Stage 2 - Unnecessary Hardcoded Values (`--stage hardcodes`):** Statically scans governed source directories (`hardcodeAudit` in `.agent-harness.json`) for hardcoded workstation paths, loopback/ephemeral port numbers, raw `setTimeout`/`sleep` magic literals, and unexplained magic numeric thresholds while keeping zero false positives on named `UPPER_SNAKE_CASE` constants, configuration defaults, or justified `// hardcode-allow: <reason>` annotations.
3. **Stage 3 - Strict Diataxis Documentation Gate (`--stage diataxis`):** Validates that `docs/` follows the four Diataxis quadrants (`tutorials/`, `how-to/`, `reference/`, `explanation/`, plus configured `diataxisAllowedExtraDirs` such as `releases/` and `progress/`), verifies `docs/README.md` indexes every quadrant document with live links, refuses empty placeholder directories and stray root docs, and checks quadrant-purity rules (for example, keeping tutorial prose out of reference schemas). Enforced strictly when `diataxisEnforce: true` (enabled in `agent-overwatch` itself) and opt-in advisory for brownfield repositories so existing projects adopt incrementally without disruption.
4. **Stage 4 - Formal Invariants & Property-Based Verification (`--stage invariants` + `tests/properties.test.mjs`):** Executes fast runtime invariant probes inside `overwatch.mjs audit` and pairs them with a deterministic seeded PRNG property-testing suite (`tests/properties.test.mjs`, `0` external dependencies, reproducible via `OVERWATCH_PROP_SEED`) that converts every historical audit finding into combinatorial counterexample checks.

## Formal Invariants Verified Continuously

Every security and integrity guarantee is expressed as a falsifiable invariant rather than a one-off happy-path example:

| Invariant | Statement | Counterexample Defense |
| --- | --- | --- |
| **Managed-Block Idempotency** | `reconcile(reconcile(doc, blk), blk) === reconcile(doc, blk)` with user-owned prefix/suffix, leading BOM, and dominant EOL preserved byte-for-byte | Random CRLF/LF, fenced decoy markers (`` ``` `` / `~~~`), marker padding, and wrapper text outside markers |
| **Fail-Closed Malformed Markers** | Missing, reversed, duplicated, or `>`-corrupted managed markers always throw `MALFORMED_MANAGED_BLOCK` | Randomized malformed marker permutations |
| **Zero-Tolerance Privacy** | Inline `// privacy-allow` and wildcard `privacyAllow: ["**"]` never waive `HARD_ZERO_TOLERANCE_KINDS`, and raw zero-tolerance tokens never serialize into JSON output | Randomized secrets (`AIza`, `ghp_`, `sk-`, `AKIA`, JWT, including trailing `-`), `*.t3.codes`, case-mixed hostnames, `--model=` flags, Drive URLs/IDs, operator identities |
| **Same-Line Token Isolation** | Declarative `privacyAllow` pattern rules match only the matched token, never the whole line | Randomized `(allowedPath, realLeakPath)` pairs on one line, including minified `.agent-harness.json` |
| **Optimization Equivalence** | Whole-file candidate-line privacy pre-filtering returns results identical to brute-force line-by-line scanning | Randomized multi-line CRLF/LF documents mixing clean code, leaks, placeholders, and inline exemptions |
| **Dry-Run Zero Mutation** | `init --dry-run`, default `adopt`, and default `upgrade` leave files, directories, and symlinks unchanged | Directory- and symlink-aware `snapshotTree()` equality checks |
| **Manifest & Git Containment** | Manifest keys stay POSIX-relative under `scripts/agent/` with 64-hex SHA-256 on regular in-repo files; `checkGitSafety` strips inherited `GIT_DIR` and translates `--show-prefix` in subdirectories | Randomized traversal keys, arrays, empty maps, directories, symlinks, worktree common-dir locks, and decoy `GIT_DIR` |

## Three-Stage Performance & Hardware Utilization Discipline

Performance optimization follows three strictly ordered stages:

1. **Profile & locate bottlenecks:** Record repeatable multi-run baseline timings (`ms`) and isolate exact I/O, regex, and subprocess hot spots before changing a single line.
2. **Eliminate algorithmic, parallelization, and redundant I/O bottlenecks:** Share tracked-file and identity inventories across `privacy-scan`, `audit-guard`, and `doctor` inside `overwatch.mjs verify`; overlap async external probes (`git`, `rclone`, optional T3 CLI) with local filesystem scanning; read each Markdown document once; and use formally verified whole-file candidate-line pre-filtering to cut regex transitions by an order of magnitude.
3. **Verify efficient utilization & zero regression:** Re-measure after optimization, emit `durationMs` per check/stage in `verify`, `doctor`, and `audit`, and prove semantic equivalence through the property suite.

## Guideline- & Forum-Backed CLI/UI Usability Proof

Human-facing tools follow [`clig.dev`](https://clig.dev/) conventions and empirical first-time-user checks:

- **Discoverability first:** `--help` groups the five everyday commands (`init`, `adopt`, `upgrade`, `verify`, `audit`) at the top with one-line copy-paste examples before advanced diagnostics and legacy delegates.
- **Actionable refusals:** Every error explains *what happened* and gives the *exact next command* to resolve or inspect it (for example, `init --dry-run` instructs `Re-run without --dry-run` rather than an invalid `--apply` hint; `verify` failures point directly to `overwatch.mjs audit --repo .`).
- **Dual-audience output:** Consistent human-readable summaries by default with deterministic `--json` output for scripts, CI pipelines, and Web AI orchestrators.

## Three-Gate Verifier Discipline and Research Evidence

Independent verification is only as strong as the questions the verifier remembers to ask. Three gates turn adversarial review into a repeatable protocol. The **Omission Audit** cross-checks the changed area against `docs/reference/requirements/operator-words.md` and pinned version or prerequisite manifests for missing items, not just against the lines in the diff. The **Wiring & Default-Path Check** confirms live production wiring with no unmounted or tree-shaken dead code, requires operator-mandated production features to default ON once verified (not parked behind `default = false` or a legacy dual-path unless the operator explicitly requested opt-in, enforced by `auditDefaultOnWiring()` / `DEFAULT_ON_WIRING_VIOLATION` through `audit.defaultOnWiring`; advisory `default-on-wiring` WARN, `--strict` FAIL, inline `default-on-allow: <reason>` waiver), requires default-path non-mocked E2E proof, and requires at least one non-mocked E2E enablement test for explicitly opt-in default-OFF guards, because a feature can pass unit tests while never reaching the default execution path. The **Fresh-Artifact Check** verifies that tested binaries and artifacts were built after the latest patch commit, eliminating stale-build false confidence.

Research evidence complements those gates on the worker side. A worker slice returns a `RESEARCH_EVIDENCE` block citing primary docs, Context7, or search results for unfamiliar APIs and Round-2+ fixes, or emits an explicit `RESEARCH_NEEDED:` block when a subagent lacks research tools; silent fallback to parametric memory is an anti-pattern because stale model memory is the most common source of confidently wrong fixes. The verifier can then treat missing or uncited evidence as a finding rather than an assumption.

## Anti-Drift Gates: Runtime Proof, Launchability, Successor, Violations & Reply Caps

- **Target-Host Runtime & Capability Proof Gate:** `runtimeProof` in `.agent-harness.json` is opt-in (`enabled: false`, `hosts: []`, `requireAccelerator: false`, `requiredRuntimes: []`, `minGpuUtilizationPercent: 0`, `proofPath`, `maxProofAgeHours`) and is evaluated by `overwatch.mjs wakeup` to render a `Runtime Proof:` line plus a `runtimeProof` JSON block. Disabled or unconfigured checks return status `not-configured` with `ok: true` and zero warnings (no accelerator noise for non-accelerator repos). When enabled with declared `hosts`, every declared host needs its own proof entry and the gate never falls back to the local host; every declared `requiredRuntimes` capability key (generic keys such as `node` or `docker`) must be `true` on that host, and when `requireAccelerator` is true or `requiredRuntimes` includes `"gpu"`, a real device and non-zero utilization are required and silent local/CPU fallback fails closed with `RUNTIME_PROOF_MISSING`, `RUNTIME_PROOF_INVALID`, `RUNTIME_PROOF_MISSING_HOST`, `RUNTIME_PROOF_STALE`, `RUNTIME_ACCELERATOR_UNLINKED`, `RUNTIME_GPU_IDLE`, or `RUNTIME_CPU_FALLBACK` promoted to `critical` regardless of `--strict`.
- **Never-Blame-Input Verification Rule:** inspect raw inputs/metadata/artifacts/logs (dimensions, checksums, decode logs, rendered output on the declared host) before blaming inputs, environment, or hardware; a green unit test or partial artifact does not excuse an unverified runtime claim.
- **First-Run Cold-Start Launchability Gate:** milestone and release sign-off require real end-to-end startup and execution appropriate to the project type (CLI, library, service, UI, or app), plus fresh rendered UI/output artifacts when UI/visual output exists, not only green unit tests.
- **Launch-Successor-Before-Settle:** before stopping, settling, or archiving a rotating thread, confirm the successor is `running` via `t3_thread_list` and record `session-record --successor-running true` (`SUCCESSOR_NOT_RUNNING` warns, critical under `wakeup --strict`) so no 0-active-session gap opens.
- **2-Turn Violation Escalation:** record a repeated `VIOLATION` with `session-record --violation <code>`; the same normalized code on 2 consecutive turns increments `violationStreak` to `>= 2` and emits `VIOLATION_ESCALATION_REQUIRED`, which directs dispatch of a bounded cleanup worker instead of re-reporting the same finding.
- **Strict Reply-Length Cap & Approval Friction:** keep supervision replies delta-only at `<= 12-15` lines, use `Always allow` on Turn 2 (first active MCP turn in a fresh Web chat), and keep handoffs `<= 20` lines to prevent `100+`-click approval churn and early chat context rot.

## Structured Requirement Audits, Declarative Custom Checks & Anti-Bloat Guards

`requirementBlockAudit` distinguishes *claims of incomplete work* from ordinary prose. Earlier heuristics could mistake an emphasis-wrapped word such as `**partial**` in a sentence for a status declaration, which erodes trust in the audit. The structured parser therefore recognizes only explicit status contexts: line-oriented status fields (`Status: DEFERRED`, `- **Status:** BLOCKED`, `result = blocked`), line-leading status badges and upper-case `MARKER:` labels, bracket badges (`[PARTIAL]`), Markdown table status columns or exact-marker cells, shields.io status badges, and HTML badge spans/images. Negation guards (`No deferred`, `zero stubs`, `not blocked`), code-fence/inline-code exclusion, identifier-boundary rejection, and configured marker casing keep findings accurate; raw `operator-words.md` and archive prose remain excluded, and `requirements` paths/ignore regexes make requirement and archive locations configurable per repository.

The audit stage is extensible without shell execution. Declarative `audit.customChecks` entries are argv-only commands with repo-confined `cwd`, bounded `timeoutMs`/`maxBuffer`, and sanitized environment; they appear as `custom:<name>` checks where required failures are hard failures and optional `required: false` failures are advisory `WARN` findings promoted under `--strict`. Privacy hooks are declarative as well: `privacy.allowRules` merges with legacy `privacyAllow` rules while hard zero-tolerance leak kinds remain unwaivable, and case-insensitive `privacy.ignorePathRegexes` skip configured repo-relative paths before reading with sync/async parity.

Living documents such as `_handoff/HANDOFF.md`, `TODO.md`, and (when project uses Drive/rclone) raw `.md` Drive `INDEX.md` (with mandatory `docs/`) are context-engineering surfaces, not append-only logs. The anti-bloat guard (`auditLivingDocs()`, `audit.maxLivingDocBytes`, `audit.livingDocs`) keeps them as a strict `<=1-page pointer map` by flagging files above the byte ceiling with advisory `WARN` findings that become hard `FAIL`s under `--strict`, guiding history into small single-purpose docs under `docs/releases/`, `docs/decisions/`, `research/<topic>/`, and `results/YYYY-MM-DD-<label>/`. Progressive-disclosure `Skills` bundles apply the same modularity to supervisor instructions: lean `SKILL.md` entry points route semantic intent to small owned `references/` files so standing context stays focused and `agent-harness` gates remain version-neutral.

## Strict Diataxis Documentation Compass

Keeping documentation separated into four purpose-built quadrants prevents reference tables from bloating quickstart tutorials and prevents conceptual architecture rationale from getting buried inside CLI flag lists:

- **Tutorials (`docs/tutorials/`):** Learning-oriented numbered walkthroughs that get a first-time user to a working result quickly.
- **How-To Guides (`docs/how-to/`):** Goal-oriented recipes for specific operational tasks (Web AI supervision, safe session rotation, opt-in swarms).
- **Reference (`docs/reference/`):** Dry, accurate lookup tables for every CLI flag, exit code, and `.agent-harness.json` key (verified at 100% coverage by `scripts/verify-release.mjs`).
- **Explanation (`docs/explanation/`):** Conceptual architecture, failure taxonomy, compute policy, invariants, and design trade-offs.
