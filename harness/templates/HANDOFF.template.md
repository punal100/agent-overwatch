# Session Handoff

- **Timestamp (UTC):** YYYY-MM-DD HH:MM UTC
- **Branch & HEAD:** `<branch>` @ `<short-sha>` (`git status` clean: yes)
- **Rotation Reason:** `<focused-goal-complete | 2h-age-cap | 200k-token-cap | recovery-reset>`

## Completed This Session
- `<sha>` — `<REQ-ID> <summary>` (`<exact tests verified>`)

## Key Findings & Ruled-Out Paths
- `<concise verified fact or ruled-out dead end so the next session never repeats it>`

## Next Bounded Objective
- **Step & Governing Rows:** `STEP-N` (`REQ-01`, `REQ-02`)
- **Target Files:** `<exact paths>` (Frozen / Out-of-Scope: `<frozen paths>`)
- **Verification Commands:**
  - `node scripts/agent/audit-guard.mjs --strict-diff`
  - `<project build & test commands>`
