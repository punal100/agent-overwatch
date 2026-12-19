# Adversarial Gates

Load this reference when running a milestone, release, or UI review, checking content-anchored evidence, or writing the final structured verdict. Keep every check read-only (`edit: deny`).

## Blocking Criteria (Strict Stopping Rule)

Block ONLY on these defects; report comments, naming, or doc phrasing as non-blocking notes at most and stop once the criteria are settled:

- **Functional bugs:** broken behavior on the requested task, default invocation path, edge inputs, or fail-closed error handling.
- **Failing real tests:** compiled or targeted tests that fail in the current tree; skipped, mocked, or stale tests presented as complete count as failures.
- **Silent CPU fallback:** work that falls back to CPU or a degraded path when an accelerator/capability check is required without failing closed, including `RUNTIME_PROOF_MISSING`, `RUNTIME_PROOF_INVALID`, `RUNTIME_PROOF_MISSING_HOST`, `RUNTIME_PROOF_STALE`, `RUNTIME_ACCELERATOR_UNLINKED`, `RUNTIME_GPU_IDLE`, and `RUNTIME_CPU_FALLBACK`.
- **Unwired/default-OFF production code:** dead code, unwired flags, direct-path-only implementations, or operator-mandated production features parked behind `default = false` or a legacy dual-path opt-in unless the operator explicitly requested opt-in. Default-ON production wiring requires default-path non-mocked E2E proof.
- **Privacy/frozen-surface leaks:** private paths, hostnames, provider/model slugs, credentials, personal identifiers, or edits to frozen files.
- **Merge conflicts:** conflicting hunks, duplicate-writer collisions, or a dirty integration tree.

## Task-First Edge-Case Checklist

- **Boundaries and inputs:** empty lists, missing files, huge inputs, duplicate names, null or malformed config, and values exactly at each threshold.
- **Filesystem safety:** symlink escapes, path traversal, case collisions, Windows and POSIX path parity, read-only targets, and partial writes.
- **Behavior and wiring:** default-path reachability, Default-ON production wiring, fail-closed behavior on invalid input, idempotent repeat runs, rollback or backup behavior, and clear exit codes.
- **Target-host runtime proof:** when compute host(s)/capabilities are declared (`runtimeProof.hosts` config or `_handoff/HANDOFF.md` Compute Lease), every declared host on target is verified without silent local or degraded fallback, with linked required runtime capabilities and non-zero utilization when accelerator required; fail closed on silent CPU fallback codes `RUNTIME_PROOF_MISSING`, `RUNTIME_PROOF_INVALID`, `RUNTIME_PROOF_MISSING_HOST`, `RUNTIME_PROOF_STALE`, `RUNTIME_ACCELERATOR_UNLINKED`, `RUNTIME_GPU_IDLE`, `RUNTIME_CPU_FALLBACK`.
- **Never-blame-input:** raw inputs/metadata/artifacts/logs inspected (dimensions, checksums, decode, raw values, device logs) before attributing failures to inputs, environment, or hardware; worker failure summaries treated as hypotheses until raw evidence confirms them.
- **Cold-start launchability:** real end-to-end startup and execution appropriate to the project type (CLI, library, service, UI, or app), plus fresh rendered UI/output artifacts when UI/visual output exists verified before milestone/release sign-off, not just green unit tests. When rotation is claimed, successor `running` status confirmed via `t3_thread_list` and `session-record --successor-running true` before settle (`SUCCESSOR_NOT_RUNNING`), with no mid-wave rotation while child workers ran.
- **Error handling:** error classification, retry bounds, secret and path redaction, no credential exposure, and no swallowed failures.
- **Scope:** unrelated files untouched, generated artifacts accounted for, `.cache/briefs/` cleaned, and no private paths, hostnames, provider/model slugs, or credentials in tracked files.

## Content-Anchored Fresh Artifacts

- Verify tracked-source mtime <= binary mtime via `git ls-files` (excluding generated build manifests) AND `.cache/build-stamp.json` storing the git-tracked input tree/dirty hash AND artifact SHA-256.
- Run `node scripts/agent/overwatch.mjs fresh-artifact --repo . --artifact <path> --json`; use `--write` only after a clean rebuild.
- Reject stamps that only record HEAD SHA, evidence derived from walking gitignored paths, artifact hash mismatches, or copied outputs from another tree.

## Verdict Schema

Return exactly one top-level verdict token: `APPROVE_MERGE`, `APPROVE_RELEASE`, or `HOLD_FOR_FIX`.

- `verdict`: one of the three tokens.
- `scope`: commit SHA, diff range, or artifact identifier reviewed.
- `gates`: list of each gate run, command, exit code, and PASS/FAIL/WARN result.
- `omissionAudit`: missing, partial, deferred, or substituted items with citations.
- `wiringCheck`: default-path trace result, whether operator-mandated features default ON once verified (parked `default = false` or legacy dual-path opt-in flagged unless operator-requested), default-path E2E proof, and any unwired or dead paths.
- `freshArtifacts`: artifact paths, content hash status, mtime status, and whether they match the current tree.
- `findings`: each finding includes severity, exact `file:line`, evidence, and impact.
- `blockers`: blocking-criteria findings; empty only for `APPROVE_MERGE` or `APPROVE_RELEASE`.
- `requiredFixes`: minimal actionable fixes tied to blockers.

## Approval Rules

- Use `HOLD_FOR_FIX` when any blocking criterion exists: functional bug, failing real test, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leak, or merge conflict.
- Use `APPROVE_MERGE` only after green compiled/targeted tests and all task-first criteria pass for the current tree.
- Use `APPROVE_RELEASE` only when merge criteria pass and milestone/release checks, notes, and packaging checks are freshly verified (including Target-Host Runtime Proof, Never-Blame-Input, and Cold-Start Launchability).
- Never mutate files to make a gate pass during verification; report the fix instead.

## Column-0 /goal Spawn Contract
- EVERY spawned session (t3_thread_launch, delegate_task, rotations) starts column-0 `/goal ` (zero attachments/leading whitespace/BOM; pointer <=500 chars, <4,000 max) naming Objective, Target Files, Constraints, Completion Conditions; `delegate_task` omit role or pass role: "general" (non-general prepends `Act as ...` and breaks ^/goal), put read-only role rules (edit: deny) inside /goal, keep `interactionMode: "plan"` for read-only reviewers; spawn without column-0 /goal = VIOLATION.
