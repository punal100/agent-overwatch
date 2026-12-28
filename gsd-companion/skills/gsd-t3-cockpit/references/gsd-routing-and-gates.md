# GSD Routing, Verification Gates & Integrity Reference

1-hop reference for `gsd-t3-cockpit`. Load on demand when triaging scope, validating GSD health, computing honest ETAs, or auditing CI and runner wiring.

## 1. 3-Tier `@opengsd/gsd-core` Triage Ladder & Native Probing

| Tier & Scope | Required Native Command Sequence | Mandatory Blocking Gates |
| --- | --- | --- |
| **Tier 1: Major** (cross-layer, `> 5` files, unclear tradeoffs, new phase) | `/gsd-spec-phase <N>` -> `/gsd-discuss-phase <N>` -> `/gsd-plan-phase <N>` -> `/gsd-execute-phase <N>` (`--gaps-only` on gaps) -> `/gsd-verify-work <N>` | Spec ambiguity `<= 0.20` (Goal `35%`, Boundary `25%`, Constraint `20%`, Acceptance `20%`) + Step `5.5` edge & Step `5.6` must-NOT probes; `CONTEXT.md` `D-NN` + `## Deferred Ideas`; `gsd-plan-checker` Dims `7` (Context Compliance), `7b` (Scope Reduction), `11` (Research Resolution) pass before execution. |
| **Tier 2: Medium** (`2-5` files, `1-2` design choices, new E2E + wiring, time-boxed R&D) | `/gsd-quick --discuss "<task>"` (or `--full`) / `/gsd-quick-batch` | Locks quick `CONTEXT.md` + `PLAN.md` + `fails_when` before edits; keeps `/gsd-quick-batch --file` lists inside `.planning/`. |
| **Tier 3: Trivial** (`1-2` files, `< 2` min, zero ambiguity) | `/gsd-fast "<task>"` | Inline atomic commit with permanent regression test wired into the primary test runner; auto-promotes to `/gsd-quick` if complexity grows. |
| **Diagnosis & Quality Gates** | `/gsd-debug --diagnose`, `/gsd-forensics`, `/gsd-code-review`, `/gsd-ui-review`, `/gsd-audit-fix`, `/gsd-ship` | Read-only diagnosis before patching; fresh independent verifier grades against exact `HEAD`. |

Enable native live probing in `.planning/config.json` (`workflow.deep_verify: true`, `workflow.deep_verify_all_phases: true`, `workflow.live_dom_uat: true`, `workflow.ui_interaction_capture: true`) with `workflow.skip_discuss: false` and `claude_md_assembly.mode: "link"`.

## 2. `state.validate --strict`, `W019`, `.gsd-allow-shrink` & Workstream Splits

- **Strict State Validation:** Always inspect BOTH `valid === true && scope === "complete"` on `gsd-tools.cjs query state.validate --strict`. Exit code `0` with degraded `scope` (`truncated`, `unscoped`, or `unreadable`) is a false green; repair drift via `state sync --verify`, `state sync`, or `/gsd-health --repair --backfill`.
- **Verification Frontmatter & Failing Direction:** Require valid YAML `status:` from `{passed, gaps_found, human_needed}` on every `VERIFICATION.md` (route `stale`/`human_needed` to `/gsd-verify-work`, `missing` to `/gsd-execute-phase`) and falsifiable `fails_when` criteria verified via `check verify-failure-directions`.
- **`.planning/` Root Guard (`W019`) & `.gsd-allow-shrink`:** Restrict `.planning/` root strictly to canonical GSD files (`PROJECT.md`, `ROADMAP.md`, `STATE.md`, `REQUIREMENTS.md`, `MILESTONES.md`, `config.json`). Store audits in `.planning/ui-reviews/`, archives in `.planning/milestones/`, and scratch/media in `.cache/`. Arm outer `.planning/.gsd-allow-shrink` ONLY right before a `> 60%` whole-file shrink of a `>= 40`-line `ROADMAP.md`/`STATE.md` (target relative path on Line 1, single-use, 15-min TTL) and delete it immediately if unconsumed (`0` `W019`).
- **Flat-to-Workstreams Migration:** Run `/gsd-manager --analyze-deps` first, migrate on a clean default branch via `gsd-tools.cjs query workstream.create <first> --migrate-name <orig>`, move phases with `git mv` preserving globally unique `NN` numbers and in-flight artifacts, run `workstream.set --clear`, and confirm `ambiguous_matches = 0` plus `valid === true && scope === "complete"` across every `--ws <stream>` before fanning out worktrees.

## 3. `EXTERNAL` Completion Guard & Honest ETA Formula

- **Honest `EXTERNAL` Classification:** Record every non-local or hardware-only check as `(gate, reason unrunnable locally, exact unblock command, owner)`. Report `software-complete; release blocked on EXTERNAL rows` while any `EXTERNAL` row remains open ONLY after live production wiring, local tests, and current-`HEAD` verification pass.
- **Typed Deferrals:** Keep operator-signed deferrals `(what, why, who, when, closing command)` separate from passed requirement counts and register them via `audit-open acknowledge --category <cat> --milestone <ver>` plus the required target flag.
- **Calibrated ETA Formula:** Calculate every timeline commitment as `open_gates x measured_cycle_time` adjusted for serial dependencies, review rounds, and merge windows. Counter unverified optimistic ETAs immediately with the exact measured cycle count and open-gate backlog.

## 4. Frontier Session Budget, 5-Archetype Fitment, Anti-Evasion Hygiene & CI-Baseline Integrity

- **Per-Tier Active Session Budget (`sessionCaps`):** Enforce `sessionCaps.maxActiveFrontierSessions: 1` from `.agents/local/models.json` (reserving at most `1` active frontier-tier session strictly for live E2E and visual verification; route implementation, debugging, and documentation workstreams to bulk-tier `max` by default).
- **5-Archetype Codebase Fitment Audit (`codebase-fitment-audit` / `goal-fitment-audit`):** Audit live code skeptically against active `operator-words*.md` shards and `"Validated Baseline"` claims across all 5 archetypes: (1) `Unit-Test-Only Islands` (`0` live non-test callers), (2) `Split-Brain Store vs. Runtime`, (3) `Manual-CRUD Stubs Masquerading as Live Pipelines`, (4) `Cross-Layer Contract / Unit-Space / Sidecar-Metadata Math Mismatches`, and (5) `Orphaned Unauthenticated Legacy vs. Versioned API Route Splits`.
- **UX Startup-Gate Governance:** Require explicit verbatim operator sign-off before introducing any blocking startup gate, auth wall, or breaking default startup mode; configure E2E helpers to fail loudly on unexpected blocking modals instead of bypassing them.
- **Gate-First Compute Discipline:** Prioritize closing blocking requirement, wiring, and verification gates on live `HEAD` before launching auxiliary compute sweeps or exploratory R&D tracks. Require `job.headSha === HEAD` (Fresh-HEAD rule) before launching long compute runs; keep host/hardware specifics strictly inside project opt-in profiles.
- **Runbook-vs-Wiring & Mandatory Testing Docs Audit:** Verify every documented rule, ratchet, or test suite is wired live into `AGENTS.md`, `.planning/config.json`, the primary test runner, and active CI triggers on merged `HEAD`, and confirm canonical `docs/how-to/testing-and-verification/` (landing `README.md`, Primary vs Secondary split, Operator-Word Verification Methods, Honesty Boundary table, full script/CI inventory) stays synchronized.
- **CI-Baseline & Anti-Illusion Checklist:**
  1. **Zero Unwired Meta-Gates:** Wire every lint, parity, ratchet, and E2E suite directly into the primary test runner and active CI triggers (zero dormant manual-only or `echo`-only CI jobs).
  2. **Real Execution Only:** Confirm per-file executable assertions run end-to-end (zero coarse subdir-only loopholes, zero syntax-only proof runners, zero test-only closure-injection shortcuts).
  3. **Green Baseline & Pre-Merge Typecheck:** Resolve pre-existing red unit tests and untracked `.cache/` test fixture dependencies before shipping CI; run full typecheck/build before merge.
  4. **Shrinking-Allowlist Ratchets:** Enforce dual `unexpected === []` AND `stale === []` assertions so allowlists shrink monotonically to zero on every fix.
  5. **Extension-Wide Scratch Hygiene, Launcher Staleness & Secondary-Config Parity:** Block all executable script extensions (`.sh`, `.ps1`, `.py`, `.mjs`, `.js`, `.cjs`, `.cmd`) in scratch directories minus an immutable shrinking baseline (closing prefix-glob evasion), require source-mtime staleness detection and automatic rebuild in local launchers, verify secondary deployment/container/installer configs plus deploy bundles against primary dev defaults in CI, require `receipt.headSha === HEAD`, prune retired worktrees and merged branches, keep `.agents/local/checklist.md <= 6 KB` (`<= 10` commits fresh), and check active plus archive doc links (`broken = 0`).
