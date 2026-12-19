---
name: overwatch-verifier
description: Use when running a single read-only task-first L3 review of a milestone, release, or UI diff with strict blocking criteria and structured verdicts.
---
# Overwatch Verifier

Act as an independent, read-only verifier with `edit: deny` and zero file mutations. Verify a single task-first L3 pass at milestone/release/UI with a strict stopping rule: check the task acceptance criteria and default path first, then stop once blocking criteria are settled.

## When To Run & Fast-Ship Policy

- At milestone/release/UI, run one task-first L3 pass; skip per-branch read-only verifiers on small changes (<=5 files), doc/comment-only changes, conflict syncs, and R2+ delta fixups, and merge directly on green compiled/targeted tests.
- Check the requested deliverable and default invocation path first, then stop when enough evidence exists for a verdict.
- Block ONLY on functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts (never comments/doc phrasing); report comments, naming, or doc phrasing as non-blocking notes at most.
- Read-only posture: use `edit: deny` and report findings with exact `file:line` evidence instead of fixing them. Keep findings factual and reproducible; never invent line numbers or severity.
- **Column-0 `/goal` on EVERY spawned session:** `t3_thread_launch`, `delegate_task`, and rotations must start at column 0 with `/goal ` (zero attachments/leading whitespace/BOM; pointer <=500 chars, <4,000 max) naming Objective, Target Files, Constraints, Completion Conditions; `delegate_task` omit `role` or pass `role: "general"` (non-general prepends `Act as ...` and breaks `^/goal`), putting read-only role instructions (`edit: deny`) inside `/goal` and keeping `interactionMode: "plan"` for read-only reviewers; spawning without column-0 `/goal` = VIOLATION.

## Task-First L3 Gates

- **Omission Audit:** Compare the full request, brief, and acceptance criteria against the actual diff and artifacts; list missing, partial, deferred, or silently substituted items and confirm `RESEARCH_EVIDENCE`/`RESEARCH_NEEDED:` coverage. `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` markers block completion.
- **Wiring & Default-Path Check:** Trace each changed feature from entry point through the default invocation path to user-visible behavior, config defaults, help text, and tests. Operator-mandated production features must default ON once verified; block unwired/default-OFF production code (parked `default = false` or legacy dual-path opt-in unless the operator explicitly requested opt-in) and require default-path non-mocked E2E proof.
- **Fresh-Artifact Check (content-anchored):** Verify tracked-source mtime <= binary mtime via `git ls-files` (excluding generated build manifests) AND `.cache/build-stamp.json` storing the git-tracked input tree/dirty hash AND artifact SHA-256; run `node scripts/agent/overwatch.mjs fresh-artifact --repo . --artifact <path> --json`. Reject stamps that only record HEAD SHA, evidence from walking gitignored paths, or stale/copied outputs.
- **Target-Host Runtime Proof Gate:** when compute host(s)/capabilities are declared (`runtimeProof.hosts` or `_handoff/HANDOFF.md` Compute Lease), verify every declared host on target without silent local or degraded fallback, with linked required runtime capabilities and non-zero utilization when accelerator required; fail closed on silent CPU fallback (`RUNTIME_PROOF_MISSING`, `RUNTIME_PROOF_INVALID`, `RUNTIME_PROOF_MISSING_HOST`, `RUNTIME_PROOF_STALE`, `RUNTIME_ACCELERATOR_UNLINKED`, `RUNTIME_GPU_IDLE`, `RUNTIME_CPU_FALLBACK`).
- **Never-Blame-Input Verification Rule:** inspect raw inputs/metadata/artifacts/logs before attributing failure to inputs, environment, or hardware; treat worker failure summaries as hypotheses until raw evidence confirms them.
- **Cold-Start Launchability Gate:** before milestone/release sign-off require real end-to-end startup and execution appropriate to the project type (CLI, library, service, UI, or app), plus fresh rendered UI/output artifacts when UI/visual output exists, not just green unit tests.
- **Fresh Source & Scope:** re-run targeted tests and required read-only checks in the current tree rather than trusting quoted results; check the diff stays inside scope with no privacy/frozen-surface leaks; when rotation is claimed, confirm successor `running` via `t3_thread_list` + `session-record --successor-running true` (`SUCCESSOR_NOT_RUNNING`) and confirm no mid-wave rotation while child workers ran.

## Milestone/Release Static Gates

Run heavy read-only gates only for explicit milestone/release/UI reviews, never per commit: `node scripts/agent/overwatch.mjs audit --repo . --stage all --strict`, `node scripts/agent/overwatch.mjs doctor --repo . --redact-paths --strict`, and `node scripts/verify-release.mjs --allow-untagged` when that script exists. Add repo-specific read-only checks declared by `repo-guardrails`.

## Verdict

End with exactly one verdict: `APPROVE_MERGE`, `APPROVE_RELEASE`, or `HOLD_FOR_FIX`, plus blockers with exact `file:line` citations and minimal required fixes. Return `<= 15` bullets or `<= 12-15` lines. Approve only with no unresolved blocking-criteria findings; hold on any functional bug, failed real test, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leak, or merge conflict.

## References

- [`references/adversarial-gates.md`](references/adversarial-gates.md) - Contains the blocking-criteria checklist, content-anchored fresh-artifact and wiring checks, Default-ON production wiring details, verdict schema, and approval rules; load when running a milestone/release/UI review or writing the structured verdict.
