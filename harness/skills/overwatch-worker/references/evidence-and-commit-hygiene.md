# Evidence and Commit Hygiene

Load this reference when gathering proof, formatting measurements, checking fresh artifacts, or finalizing commits and handback.

## Inner Loop & Fresh-Artifact Proof

- Run the `< 5s` inner loop before every commit/merge: `git diff --check`, privacy scan, targeted tests for touched modules, and the verbatim `operator-words.md` check.
- Heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans run only at explicit milestone/release.
- **Content-anchored fresh artifact:** check tracked-source mtime <= binary mtime via `git ls-files` (excluding generated build manifests) AND `.cache/build-stamp.json` storing the git-tracked input tree/dirty hash AND artifact SHA-256.
- Run `node scripts/agent/overwatch.mjs fresh-artifact --repo . --artifact <path> --json`; use `--write` only after a clean rebuild from the current tracked tree.
- Never walk gitignored paths for freshness and never stamp only HEAD SHA onto cached outputs; reject stale, cached, or copied evidence.
- Do not commit generated caches, local overrides, or temporary files; clean `.cache/briefs/` after use.

## Empirical Repro Format

- State the exact command, working directory, Node or runtime version, and sample count.
- Separate expected behavior from observed behavior with one concrete example input and output.
- For bugs, record the failing test or command before the fix and the passing result after the fix.
- Mark any claim that depends on an external service or unavailable artifact with `RESEARCH_NEEDED:` instead of a placeholder result.
- **Runtime capability proof:** record every declared host on target without silent local or degraded fallback (`runtimeProof.hosts`), linked required runtime capabilities, and non-zero utilization when accelerator required; fail closed on silent CPU fallback (`RUNTIME_PROOF_MISSING`, `RUNTIME_PROOF_INVALID`, `RUNTIME_PROOF_MISSING_HOST`, `RUNTIME_PROOF_STALE`, `RUNTIME_ACCELERATOR_UNLINKED`, `RUNTIME_GPU_IDLE`, `RUNTIME_CPU_FALLBACK`). When a build is broken, cancel queued runs immediately and keep the next job pre-staged.
- **Never-Blame-Input raw inspection:** inspect raw inputs/metadata/artifacts/logs (dimensions, checksums, decode/raw values, device logs) before claiming inputs, environment, or hardware are defective; treat worker summaries as hypotheses until raw evidence confirms them.
- **Cold-start launchability proof:** before milestone/release sign-off record real end-to-end startup and execution appropriate to the project type (CLI, library, service, UI, or app), plus fresh rendered UI/output artifacts when UI/visual output exists; green unit tests alone are not enough.

## Before/After Benchmark Table

Use the same command, environment, and sample size for both sides. Keep the table compact and include it in the handback or the owning brief when runtime or compute behavior changed.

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
- Keep one logical change per commit with a clear message; avoid squashing unrelated edits into the slice.
- Run `git diff --check`, the privacy scan, and targeted tests for touched modules before committing; ensure ASCII/LF and repository line-ending rules hold.
- Scan the staged diff for private paths, hostnames, provider/model slugs, credentials, and personal identifiers.
- Commit without pushing, merging, or tagging unless the brief explicitly directs it, then record the commit SHA for the handback.

## Structured Handback

- Report `status`, `files` created or modified, test commands with exit codes, the optional performance table, fresh-artifact result, commit SHA, and any blockers or residual risks.
- Keep the handback concise (`<= 12-15` lines in chat, `<= 20`-line handoff in `_handoff/HANDOFF.md`) and link every artifact by repository-relative path.
- Mention follow-up work explicitly as a recommendation, never as already completed.

## Column-0 /goal Spawn Contract
- EVERY spawned session (t3_thread_launch, delegate_task, rotations) starts column-0 `/goal ` (zero attachments/leading whitespace/BOM; pointer <=500 chars, <4,000 max) naming Objective, Target Files, Constraints, Completion Conditions; `delegate_task` omit role or pass role: "general" (non-general prepends `Act as ...` and breaks ^/goal), role rules inside /goal; spawn without column-0 /goal = VIOLATION.
