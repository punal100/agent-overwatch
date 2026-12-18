# Adversarial Gates

Load this reference when running a full adversarial audit, checking documentation purity, or writing the final structured verdict. Keep every check read-only.

## Adversarial Edge-Case Checklist

- **Boundaries and inputs:** empty lists, missing files, huge inputs, duplicate names, null or malformed config, and values exactly at each threshold.
- **Filesystem safety:** symlink escapes, path traversal, case collisions, Windows and POSIX path parity, read-only targets, and partial writes.
- **Behavior and wiring:** default-path reachability, Default-ON production wiring (operator-mandated features default ON once verified; parked `default = false` or legacy dual-path opt-in is a blocker unless the operator explicitly requested opt-in), default-path non-mocked E2E proof, fail-closed behavior on invalid input, idempotent repeat runs, rollback or backup behavior, and clear exit codes.
- **Target-host runtime proof:** declared compute host(s) (`runtimeProof.hosts` config or `_handoff/HANDOFF.md` Compute Lease) inspected instead of assuming the local host; linked GPU/CUDA/TRT runtimes and non-zero GPU utilization verified; fail closed on silent CPU fallback codes `RUNTIME_PROOF_MISSING`, `RUNTIME_PROOF_INVALID`, `RUNTIME_PROOF_MISSING_HOST`, `RUNTIME_PROOF_STALE`, `RUNTIME_ACCELERATOR_UNLINKED`, `RUNTIME_GPU_IDLE`, `RUNTIME_CPU_FALLBACK`.
- **Never-blame-input:** raw metadata and artifacts inspected (dimensions, checksums, decode, raw values, device logs) before attributing failures to footage, datasets, or hardware; worker failure summaries treated as hypotheses until raw evidence confirms them.
- **Cold-start launchability:** automated weight/prerequisite bootstrap, live server startup, and fresh rendered UI/output artifacts uploaded verified before milestone/release sign-off, not just green unit tests. When rotation is claimed, successor `running` status confirmed via `t3_thread_list` and `session-record --successor-running true` before settle (`SUCCESSOR_NOT_RUNNING`).
- **Error handling:** error classification, retry bounds, secret and path redaction, no credential exposure, and no swallowed failures.
- **Tests and claims:** tests actually assert the claimed behavior; old passing tests still cover the old contract; no skipped, mocked, or stale evidence is presented as complete.
- **Scope:** unrelated files untouched, generated artifacts accounted for, and no private paths, hostnames, provider/model slugs, or credentials in tracked files.

## Diataxis Purity Check

- Tutorials teach a first success without mixing reference tables or background theory.
- How-to guides solve one outcome without becoming tutorials or architecture essays.
- Reference pages describe exact commands, flags, schemas, and defaults without narrative tutorials.
- Explanation pages cover rationale and tradeoffs without replacing reference facts.
- Index links resolve, no page is orphaned, and every reference pointer is annotated with what it contains and when to load it.

## Verdict Schema

Return exactly one top-level verdict token: `APPROVE_MERGE`, `APPROVE_RELEASE`, or `HOLD_FOR_FIX`.

- `verdict`: one of the three tokens.
- `scope`: commit SHA, diff range, or artifact identifier reviewed.
- `gates`: list of each gate run, command, exit code, and PASS/FAIL/WARN result.
- `omissionAudit`: missing, partial, deferred, or substituted items with citations.
- `wiringCheck`: default-path trace result, whether operator-mandated features default ON once verified (parked `default = false` or legacy dual-path opt-in flagged unless operator-requested), default-path E2E proof, and any unwired or dead paths.
- `freshArtifacts`: artifact paths, timestamps, and whether they match the current tree.
- `findings`: each finding includes severity, exact `file:line`, evidence, and impact.
- `blockers`: findings that prevent approval; empty only for `APPROVE_MERGE` or `APPROVE_RELEASE`.
- `requiredFixes`: minimal actionable fixes tied to blockers.

## Approval Rules

- Use `HOLD_FOR_FIX` when any blocker, failed mandatory gate, missing evidence, unresolved omission, Target-Host Runtime Proof failure, input blame without raw artifact evidence, or missing cold-start launchability proof exists.
- Use `APPROVE_MERGE` only after all verifier gates and static `agent-harness` gates pass for the current tree.
- Use `APPROVE_RELEASE` only when merge gates pass and release-specific checks, notes, and packaging checks are freshly verified.
- Never mutate files to make a gate pass during verification; report the fix instead.
