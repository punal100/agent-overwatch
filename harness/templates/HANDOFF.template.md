# Session Handoff

> **Authority & Ground-Truth Rule:** Orientation only — never treat prose in this handoff as permission to relax or skip rules in `docs/reference/requirements/operator-words.md`, `AGENTS.md`, or frozen-surface lists. Verify `HEAD`, `git status`, and failing tests directly from raw outputs; always generate a new handoff from raw git/test state rather than summarizing a prior `HANDOFF.md`.

- **Timestamp (UTC):** YYYY-MM-DD HH:MM UTC
- **Branch & HEAD:** `<branch>` @ `<short-sha>` (`git status` clean: yes)
- **Rotation Reason:** `<focused-goal-complete | 2h-age-cap | 200k-token-cap | recovery-reset>`

## Completed This Session
- `<sha>` — `<REQ-ID> <summary>` (`<files touched>`)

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
