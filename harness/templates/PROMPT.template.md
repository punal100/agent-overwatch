# Task Packet: YYYY-MM-DD-NN-short-slug

- **Date:** YYYY-MM-DD
- **Goal:** `<one-sentence bounded deliverable>`
- **Governing Requirements:** `<REQ-IDs>`
- **Scope (Allowed Edits):** `<exact files or directories>`
- **Out of Scope (Frozen):** `<frozen files - zero edits allowed>`

## Acceptance Criteria
1. `<measurable functional / quantitative criterion>`
2. `<permanent unit / integration / visual check>`
3. `node scripts/agent/audit-guard.mjs --strict-diff` exits `0`

## Verification & Archival (Archive Last)
1. Delegate implementation to a single-writer subagent and independent verification to a read-only verifier subagent.
2. Land single-concern atomic commit(s).
3. Write `RESULT.md` with observed counts/metrics and move this packet folder to `_handoff/archive/YYYY-MM-DD-NN-short-slug/` only after every check exits `0`.
