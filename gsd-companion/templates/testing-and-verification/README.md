# Testing and Verification Hub -- [Replace per project: Project Name]

Drop-in landing index for `<PROJECT>/docs/how-to/testing-and-verification/README.md`. Keep this hub synchronized whenever suites, primary runners, CI workflows, or verification promises change.

## 1. Companion Verification Guides

| Guide | Purpose | When to Use |
| --- | --- | --- |
| [`run-iterative-human-e2e-and-gsd-triage.md`](run-iterative-human-e2e-and-gsd-triage.md) | Live compiled-stack human-like simulated E2E loop, media capture, self-healing vs. product-bug boundary, 8-code taxonomy, and 3-tier `@opengsd/gsd-core` triage | Before wave merges, release readiness checks, or diagnosing live UI/backend regressions |
| [`ui-ux-nitpick-and-requirements-audit.md`](ui-ux-nitpick-and-requirements-audit.md) | `ASKED` vs. `EXISTS` vs. `CLAIMED` 3-way triangulation, all 10 micro-UX nitpick methods, 12-point requirements self-audit, Binary Oracles, and pixel budgets | Auditing fresh screenshots, E2E videos, themes, viewports, and written UI specs |
| [`operator-word-verification-methods.md`](operator-word-verification-methods.md) | Verbatim `operator-words*.md` directive-to-proof mapping, 5-archetype codebase fitment verification, and explicit `EXTERNAL` gate registry | Auditing end-to-end requirement compliance, live runtime wiring, and non-local gates |

## 2. Primary `1 -> N` vs. Secondary Surface Map

Order all verification suites along the core user value chain (`Primary 1 -> N`) first so core user workflows and recovery loops execute end-to-end ahead of admin, configuration, or synthetic test-harness views.

| Order | Surface / Workflow | Classification | Entry Route / Trigger | Core Proof Assertion |
| --- | --- | --- | --- | --- |
| `Primary 1` | `[Replace per project: Core onboarding / landing workflow]` | `Primary` | `[Replace per project: /route-1]` | `[Replace per project: UI-only journey completes, rendered media naturalWidth > 0, >= 5s live progression]` |
| `Primary 2` | `[Replace per project: Core creation / processing workflow]` | `Primary` | `[Replace per project: /route-2]` | `[Replace per project: Live backend state persists and reflects across views with 0 DOM contradictions]` |
| `Primary 3` | `[Replace per project: Core review / export / recovery loop]` | `Primary` | `[Replace per project: /route-3]` | `[Replace per project: Happy path + error-recovery loop complete in <= 2 clicks with visible verdict]` |
| `Secondary 1` | `[Replace per project: Settings / user roles / administration]` | `Secondary` | `[Replace per project: /settings]` | `[Replace per project: Fail-closed role enforcement + pairwise state coverage in <= 3 clicks]` |
| `Harness 1` | `[Replace per project: Synthetic fixture or simulator sandbox]` | `Test Harness` | `[Replace per project: /harness or CLI flag]` | `[Replace per project: Drives Primary 1 -> N verification strictly as test harness, separate from production sign-off]` |

## 3. Complete Test Runner & CI Script Inventory

Wire every tracked test suite and mechanical meta-gate into both the primary local runner and active CI workflows (`push` and `pull_request`). Keep this inventory aligned 1:1 with tracked suites on disk.

| Suite / Directory | Primary Runner Command | CI Job & Trigger | Execution Mode | Owner |
| --- | --- | --- | --- | --- |
| `[Replace per project: tests/unit/]` | `[Replace per project: npm run test:unit]` | `[Replace per project: unit-tests (push, pull_request)]` | `Unit` | `[Replace per project: Core Team]` |
| `[Replace per project: tests/contract/]` | `[Replace per project: npm run test:contract]` | `[Replace per project: contract-fitment (push, pull_request)]` | `Real Execution` | `[Replace per project: Backend / API]` |
| `[Replace per project: tests/e2e/]` | `[Replace per project: npm run test:e2e]` | `[Replace per project: live-e2e (push, pull_request)]` | `Live E2E` | `[Replace per project: Full Stack / UI]` |
| `[Replace per project: tests/gates/]` | `[Replace per project: npm run test:gates]` | `[Replace per project: repo-hygiene-gates (push, pull_request)]` | `Real Execution` | `[Replace per project: Maintainers]` |
| `[Replace per project: tests/external/]` | `[Replace per project: npm run test:external -- --target <env>]` | `[Replace per project: manual-lab-signoff (manual)]` | `EXTERNAL` | `[Replace per project: Release Owner]` |

## 4. Honesty Boundary Table

Separate locally proven automated checks from live compiled-stack human-like E2E and genuinely non-local `EXTERNAL` gates so every readiness statement reflects exact verified scope on current `HEAD`.

| Verification Plane | What Passing Proves | What Passing Leaves Unproven | Required Evidence on Exact `HEAD` |
| --- | --- | --- | --- |
| **Local Automated Unit & Contract** | Pure logic, schema parsing, isolated module invariants, shrinking-allowlist ratchets, and AST/contract parity | Live compiled server wiring, real browser rendering, theme stability, navigation ergonomics, and multi-service runtime state | Primary runner exit `0`, green baseline, pre-merge typecheck/build clean, `receipt.headSha === HEAD` |
| **Live Compiled-Stack Human-Like E2E** | Real compiled backend + built frontend bundle over HTTP/WebSocket, Primary `1 -> N` UI-only flows, rendered pixels (`naturalWidth > 0`, `>= 5s` progression), pairwise/cross-surface parity, and all 10 micro-UX nitpick oracles | Dedicated physical hardware peripherals, production-only external credentials, or third-party lab environments absent locally | Local `.cache/e2e-media/<run-id>/` PNGs + videos + manifest, `0 P0 / 0 P1` in `docs/audits/ui-reviews/YYYY-MM-DD-<scope>/FINDINGS.md`, permanent wired regression tests |
| **`EXTERNAL` Hardware / Manual Sign-Off** | Physical device integration, live external service quotas, or manual human sign-off on real target hardware | Routine local code regressions already caught by local automated and live E2E gates | Explicit row in [`operator-word-verification-methods.md`](operator-word-verification-methods.md) recording `(Gate ID, Reason Unrunnable Locally, Exact Unblock Command, Owner)` |

## 5. Safety Boundary

Never claim visual, interactive, or release sign-off from unit tests alone, commit raw `.cache/e2e-media/` binaries into git, or mark `EXTERNAL` hardware gates passed without running their exact unblock command on target infrastructure.
