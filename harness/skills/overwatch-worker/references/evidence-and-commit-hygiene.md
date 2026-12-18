# Evidence and Commit Hygiene

Load this reference when gathering before/after proof, formatting measurements, or finalizing commits and handback.

## Empirical Repro Format

- State the exact command, working directory, Node or runtime version, and sample count.
- Separate expected behavior from observed behavior with one concrete example input and output.
- For bugs, record the failing test or command before the fix and the passing result after the fix.
- Mark any claim that depends on an external service or unavailable artifact with `RESEARCH_NEEDED:` instead of a placeholder result.
- **Runtime accelerator proof:** record target-host linked GPU/CUDA/TRT runtimes (`runtimeProof.hosts`) and non-zero GPU utilization; fail closed on silent CPU fallback (`RUNTIME_PROOF_MISSING`, `RUNTIME_PROOF_INVALID`, `RUNTIME_PROOF_MISSING_HOST`, `RUNTIME_PROOF_STALE`, `RUNTIME_ACCELERATOR_UNLINKED`, `RUNTIME_GPU_IDLE`, `RUNTIME_CPU_FALLBACK`). On a broken binary, halt queued GPU runs immediately and keep the next GPU job pre-staged.
- **Never-Blame-Input raw inspection:** before claiming user footage, datasets, or hardware are defective, inspect raw metadata and artifacts (dimensions, checksums, decode/raw values, device logs) instead of repeating a worker summary; treat summaries as hypotheses until raw evidence confirms them.
- **Cold-start launchability proof:** before milestone/release sign-off record automated weight/prerequisite bootstrap, live server startup, and fresh rendered UI/output artifacts uploaded; green unit tests alone are not enough.

## Before/After Benchmark Table

Use the same command, environment, and sample size for both sides. Keep the table compact and include it in the handback or the owning brief.

| Metric | Before | After | Delta | Samples | Command |
| --- | --- | --- | --- | --- | --- |
| Runtime (ms) | `<value>` | `<value>` | `<+/-X%>` | `<N>` | `<command>` |
| Memory (MB) | `<value>` | `<value>` | `<+/-X%>` | `<N>` | `<command>` |
| Output size (B) | `<value>` | `<value>` | `<+/-X%>` | `<N>` | `<command>` |

- Report real measurements only; never invent numbers or copy results from another worktree.
- Note warm-up, cold-start, and platform details when they affect the delta.
- If a change has no runtime or compute effect, state that no performance measurement applies.

## Atomic Commit Checklist

- Verify `git status --short` shows only intended paths and that no generated cache, local override, or temporary file is staged.
- Keep one logical change per commit with a clear message; do not squash unrelated edits into the slice.
- Run `git diff --check` and the narrow tests before committing; ensure line endings and encoding match repository rules.
- Scan the staged diff for private paths, hostnames, provider/model slugs, credentials, and personal identifiers.
- Commit without pushing, merging, or tagging unless the brief explicitly directs it, then record the commit SHA for the handback.

## Structured Handback

- Report `status`, `files` created or modified, test commands with exit codes, the optional performance table, commit SHA, and any blockers or residual risks.
- Keep the report concise and link every artifact by repository-relative path.
- Mention follow-up work explicitly as a recommendation, never as already completed.
