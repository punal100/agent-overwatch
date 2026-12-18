# Session Handoff

> **Authority & Ground-Truth Rule:** Orientation only - verify `HEAD`, `git status`, and failing tests from raw outputs; generate a new handoff from raw git/test state rather than summarizing a prior `HANDOFF.md`. Keep this file `<= 40` lines.

- **Timestamp (UTC):** YYYY-MM-DD HH:MM UTC
- **Branch & HEAD:** `<branch>` @ `<short-sha>` (`git status` clean: yes)
- **Rotation Reason:** `<goal-complete | 150m-age | 800-items | 30-runs | 200k-tokens | SESSION_COMPACTED | recovery>`
- **Mid-Wave & Polling / Successor Confirmation:** no mid-wave rotation while child workers run (drain active wave first); zero `Start-Sleep`/`t3_thread_wait` polling loops; confirm successor `running` via `t3_thread_list` + `session-record --successor-running true` (`SUCCESSOR_NOT_RUNNING`) before settle.

## Completed This Session
- `<sha>` - `<REQ-ID> <summary>` (`<files touched>`)

## Inner-Loop Evidence (`< 5s` per commit/merge; no full-audit ceremony)
- `git diff --check` -> exit 0; privacy scan -> privacy-clean; targeted tests for touched modules -> exit 0 (`<count>` pass); verbatim `operator-words.md` check -> clean.
- `node scripts/agent/overwatch.mjs fresh-artifact --repo . --artifact <path> --json` -> fresh (content-anchored: tracked-source mtime <= binary mtime via `git ls-files` excluding generated build manifests + `.cache/build-stamp.json` input tree/dirty hash AND artifact SHA-256; never walk gitignored paths; never stamp only HEAD SHA).

## Milestone/Release Evidence (only when applicable)
- Fast-ship verifier: skip per-branch read-only verifiers on <=5 files, doc/comment-only, conflict syncs, R2+ fixups; merge on green compiled/targeted tests.
- Single task-first L3 review (`edit: deny`) blocks ONLY functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, merge conflicts (never comments/doc phrasing).
- Heavy gates at explicit milestone/release only: `audit --stage all --strict`, `doctor --redact-paths --strict`, Diataxis, Drive workspace scans (when project uses Drive/rclone); Target-Host Runtime Proof (when `runtimeProof.hosts`/required runtime capabilities are declared: every declared host on target, no local/degraded fallback, fail on `RUNTIME_CPU_FALLBACK`), Never-Blame-Input raw inputs/artifacts/logs, Cold-Start Launchability (real end-to-end startup/execution for the project type; fresh rendered UI/output when UI/visual output exists), coupled metrics -> `<result or n/a>`.

## Key Findings & Ruled-Out Paths
- `<concise verified fact or dead end with file:line>`

## Next Bounded Objective
- **Step & Governing Rows:** `STEP-N` (`REQ-01`, `REQ-02`)
- **Target Files:** `<exact paths>` (Frozen / Out-of-Scope: `<frozen paths>`)
- **Completion Commands (Name the Evidence):** `<inner-loop commands>`; add heavy milestone/release gates only when the next step is a milestone/release.

## Operator Words Commit Check
- [ ] Initial prompt and every substantive in-between follow-up, correction, `/btw` note, and refinement recorded verbatim in `docs/reference/requirements/operator-words.md` via `node scripts/agent/record-prompt.mjs` (human-only `< 15 KiB`, no AI prose; archive older completed entries verbatim under `operator-words-archive/`).
- [ ] Commit `docs(requirements): record P<NN> verbatim operator directive` landed before code edits (or as the turn/milestone's first commit).

## Active Sessions & Harness Topology
| Session | Role | Harness | Worktree / Branch | Status |
| --- | --- | --- | --- | --- |
| `<session>` | `Main Coordinator Session` | `<harness>` | `<branch>` | `<active / handing off>` |
| `<companion>` | `<explorer / verifier / writer>` | `<harness>` | `<git worktree>` | `<read-only / single-writer>` |
- `<=3` disjoint worktrees; single-owner hotspot config files (`package.json`, build configs, schemas); dependency-ordered sequential merges; separate frontend/backend remote build locks when multiple queues exist; clean `.cache/briefs/`.

## Drive Sync Status (when project uses Drive/rclone; milestone/release closeout only; never inner-loop)
- Raw `.md` Drive `INDEX.md` + mandatory `docs/` refreshed `<YYYY-MM-DD HH:MM UTC>` against `HEAD` `<short-sha>`; receipts fresh.
- Live `code/` synced one-way PC -> Drive via `rclone sync` (primary; `gws` CLI fallback only when `rclone` or remote is unavailable); local git remains the single source of truth.
- Latest immutable `snapshots/YYYY-MM-DD-<milestone>` and newest `results/` bundle: `<links or none>`.
