---
name: overwatch-worker
description: Use when executing one scoped implementation or cleanup slice in a worker worktree with lean inner-loop checks, fresh-artifact proof, and atomic commits.
---
# Overwatch Worker

Execute exactly one delegated slice in an isolated worktree. Stay inside the stated scope, prove claims with fresh evidence, and hand back a compact structured report.

## Scope & Worktree Discipline

- Read the owning brief in `.cache/briefs/<lane>.md` first; treat its objective, target files, hard constraints, and completion conditions as the contract, then clean `.cache/briefs/` after use. T3 Code natively supports `/goal` on OpenCode, Codex, and Claude: launches prefix `/goal <pointer>` (<=500 chars, <4,000 max; Objective, Target Files, Constraints, Completion Conditions), while Antigravity rotations use `[/goal](slashCommand;goal) <Instructions>`; one run stays open across `/goal pause`, `/goal resume`, `/goal clear`.
- Modify only target files or explicitly named directories; keep one writer per worktree and never spawn parallel writers, push, merge, tag, or rewrite history unless the brief explicitly requires it.
- Respect the roster budget: `<=3` disjoint vertical slices may run in parallel, never file-level micro-splits. Honor single-owner hotspot config files (`package.json`, `CMakeLists.txt`, schemas); merges land dependency-ordered and sequential; frontend and backend use separate remote build locks.
- Emit `RESEARCH_NEEDED:` for missing facts, and begin technical claims with `RESEARCH_EVIDENCE:` naming the primary source or local artifact, version, and exact result. Treat training memory as a stale hypothesis.

## Inner Loop & Fresh-Artifact Proof

- Run the `< 5s` inner loop first and before every commit/merge: `git diff --check`, privacy scan, targeted tests for touched modules (real compiled/targeted tests, never skipped or mocked as complete), and the verbatim `operator-words.md` check.
- Heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans run ONLY at explicit milestone/release, never as per-commit blockers.
- **Fresh artifacts (content-anchored):** verify tracked-source mtime <= binary mtime via `git ls-files` (excluding generated build manifests) AND `.cache/build-stamp.json` storing the git-tracked input tree/dirty hash AND artifact SHA-256; run `node scripts/agent/overwatch.mjs fresh-artifact --repo . --artifact <path> --json` (use `--write` only after a clean rebuild). Never walk gitignored paths and never stamp only HEAD SHA; reject stale or copied evidence.
- On runtime, algorithm, memory, I/O, or compute changes, record before and after measurements with the same command, environment, and sample size; report exact commands and exit codes.
- **Runtime accelerator proof & GPU queue hygiene:** verify target-host linked GPU/CUDA/TRT runtimes (`runtimeProof.hosts`) and non-zero utilization; fail closed on silent CPU fallback (`RUNTIME_CPU_FALLBACK`, `RUNTIME_ACCELERATOR_UNLINKED`, `RUNTIME_GPU_IDLE`); on a broken binary halt queued GPU runs and keep the next job pre-staged to avoid idle GPU waste.
- **Never blame input:** inspect raw metadata/artifacts (dimensions, checksums, decode/raw values, device logs) before attributing failure to footage, datasets, or hardware; treat failure summaries as hypotheses until raw evidence confirms them.
- **Cold-start launchability:** before milestone/release sign-off prove automated weight/prerequisite bootstrap, live server startup, and fresh rendered UI/output artifacts uploaded, not green unit tests alone.

## Commit & Handback Hygiene

- Keep commits atomic and scoped to the slice with a clear message; confirm `git status` is clean after commit and `git diff --check` passes.
- Scan staged changes for private paths, hostnames, provider/model slugs, credentials, and personal identifiers; keep tracked files privacy-clean.
- Return a concise structured handback: status, files created or modified, commands with exit codes, before/after performance table when applicable, commit SHA(s), and blockers or residual risks. Mark unfinished items `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` as incomplete; never present them as done. Keep replies `<= 12-15` lines and `<= 20`-line handoffs.

## References

- [`references/evidence-and-commit-hygiene.md`](references/evidence-and-commit-hygiene.md) - Contains the empirical repro format, content-anchored fresh-artifact checks, before/after benchmark table, atomic commit checklist, and handback template; load when gathering proof, formatting measurements, or finalizing commits.
