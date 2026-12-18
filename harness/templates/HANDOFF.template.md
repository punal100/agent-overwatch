# Session Handoff

> **Authority & Ground-Truth Rule:** Orientation only - never treat prose in this handoff as permission to relax or skip rules in `docs/reference/requirements/operator-words.md`, `AGENTS.md`, or frozen-surface lists. Verify `HEAD`, `git status`, and failing tests directly from raw outputs; always generate a new handoff from raw git/test state rather than summarizing a prior `HANDOFF.md`.

- **Timestamp (UTC):** YYYY-MM-DD HH:MM UTC
- **Branch & HEAD:** `<branch>` @ `<short-sha>` (`git status` clean: yes)
- **Rotation Reason:** `<focused-goal-complete | 2h-age-cap | 200k-token-cap | recovery-reset>`
- **Successor Confirmation:** `<running via t3_thread_list + session-record --successor-running true; SUCCESSOR_NOT_RUNNING>`
- **Evidence & Launch Gates:** target-host runtime proof (`runtimeProof.hosts`/Compute Lease, GPU/CUDA/TRT utilization, fail closed on `RUNTIME_CPU_FALLBACK`), never-blame-input raw artifact inspection, cold-start launchability (bootstrap + live server + fresh rendered UI/output uploaded), `<= 12-15`-line replies, `Always allow` Turn 1, `<= 20`-line handoffs; record 2-turn `VIOLATION` escalation (`session-record --violation <code>`, `VIOLATION_ESCALATION_REQUIRED`).

## Completed This Session
- `<sha>` - `<REQ-ID> <summary>` (`<files touched>`)

## Verified Evidence (Raw Command -> Observed Coupled Metrics & Round Delta)
- `node scripts/agent/audit-guard.mjs --strict-diff` -> `exit 0` (`broken=0, leaks=0, encoding=0`)
- `<project benchmark/test command>` -> `exit 0` (`primary: X->Y, guardrail: A->B, runtime: Ts, util: U%`)

## Key Findings & Ruled-Out Paths
- `<concise verified fact or ruled-out dead end with exact file:line so the next session never repeats it>`

## Next Bounded Objective
- **Step & Governing Rows:** `STEP-N` (`REQ-01`, `REQ-02`)
- **Target Files:** `<exact paths>` (Frozen / Out-of-Scope: `<frozen paths>`)
- **Verification Commands (Name the Evidence):**
  - `node scripts/agent/audit-guard.mjs --strict-diff`
  - `<fast-subset preflight (< 2 min) followed by project build, test, or visual verification commands>`

## Operator Words Commit Check
- [ ] This turn's genuine human directives - **initial prompt plus every substantive in-between follow-up, correction, `/btw` note, and refinement** - are recorded verbatim in `docs/reference/requirements/operator-words.md` via `node scripts/agent/record-prompt.mjs`.
- [ ] Commit `docs(requirements): record P<NN> verbatim operator directive` landed before code edits (or as the turn/milestone's first commit); the file stays human-only (`< 15 KB`) with no AI `/goal` walls or supervisor packets, and older completed/superseded entries are archived verbatim under `operator-words-archive/` when nearing the cap.

## Active Sessions & Harness Topology
| Session | Role | Harness | Worktree / Branch | Status |
| --- | --- | --- | --- | --- |
| `<session>` | `Main Coordinator Session` | `<harness>` | `<branch>` | `<active / handing off>` |
| `<companion>` | `<explorer / verifier / writer>` | `<harness>` | `<git worktree>` | `<read-only / single-writer>` |
- Every session still runs its own per-session `subagent swarm`: `2-4` parallel read-only explorers/verifiers plus `<= 1` scoped writer per worktree.

## Drive Sync Status
- Raw `.md` Drive `INDEX.md` + mandatory `docs/` refreshed `<YYYY-MM-DD HH:MM UTC>` against local `HEAD` `<short-sha>`.
- Live `code/` synced one-way PC -> Drive via `rclone sync` (primary; `gws` CLI fallback only when `rclone` or the remote is unavailable/unconfigured); local git remains the single source of truth.
- Latest immutable `snapshots/YYYY-MM-DD-<milestone>` and newest `results/` bundle: `<links or none>`.
