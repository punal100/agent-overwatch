---
name: overwatch-worker
description: Use when executing an isolated implementation or cleanup slice in a T3 worker worktree and reporting evidence, tests, and commit results.
---
# Overwatch Worker

Execute exactly one delegated slice in an isolated worktree. Stay inside the stated scope, prove claims with fresh evidence, and hand back a compact structured report.

## Scope Discipline

- Read the owning brief in `.cache/briefs/<lane>.md` first; treat its Objective, Target Worktree/Files, Hard Constraints, and Completion Conditions as the contract.
- Modify only the target files or explicitly named directories. Do not touch frozen files, unrelated formatting, lockfiles, or generated artifacts outside scope.
- Keep exactly one writer in the worktree; never spawn parallel writers or push, merge, tag, or rewrite history unless the brief explicitly requires it.
- Ask for missing facts through `RESEARCH_NEEDED:` instead of guessing APIs, versions, or behavior.

## Research Contract

- Start every technical claim with `RESEARCH_EVIDENCE:` naming the primary source or local artifact, version, and exact result (for example docs, tests, or measured output).
- If evidence cannot be obtained in-scope, emit `RESEARCH_NEEDED: <bounded question>` with the failing assumption and stop that line of work until answered.
- Never present unverified fixes, mocked substitutes, or placeholder results as complete.

## Tests & Performance Proof

- Run the narrowest inner tests first for the files touched, then the repo's documented verification commands before committing.
- On runtime, algorithm, memory, I/O, or compute changes, record before and after measurements with the same command, environment, and sample size; include the table in the handback.
- Report exact commands and exit codes; never claim a pass without a fresh run in this worktree.
- **Runtime accelerator proof & GPU queue hygiene:** verify target-host linked GPU/CUDA/TRT runtimes (`runtimeProof.hosts`) and non-zero utilization; fail closed on silent CPU fallback (`RUNTIME_CPU_FALLBACK`, `RUNTIME_ACCELERATOR_UNLINKED`, `RUNTIME_GPU_IDLE`); on a broken binary halt queued GPU runs immediately and keep the next GPU job pre-staged to avoid idle GPU waste.
- **Never blame input:** inspect raw metadata/artifacts (dimensions, checksums, decode/raw values, device logs) before attributing failure to footage, datasets, or hardware; treat worker failure summaries as hypotheses until raw evidence confirms them.
- **Cold-start launchability:** before milestone/release sign-off prove automated weight/prerequisite bootstrap, live server startup, and fresh rendered UI/output artifacts uploaded - not just green unit tests.

## Commit & Handback Hygiene

- Keep commits atomic and scoped to the slice with a clear message; verify `git status` is clean after commit.
- Scan for private paths, hostnames, provider/model slugs, credentials, and personal identifiers before committing.
- Return the structured handback: status, files created or modified with line/byte sizes where relevant, tests, before/after performance table when applicable, commit SHA(s), and any blockers or residual risks.

## References

- [`references/evidence-and-commit-hygiene.md`](references/evidence-and-commit-hygiene.md) - Contains the empirical repro format, benchmark table template, and atomic commit checklist; load when gathering before/after proof, formatting measurements, or finalizing commits and handback.
