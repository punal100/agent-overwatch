# verify-claims — Strict Read-Only Ground-Truth Verification

**When to use:** Pure 1-click skeptical read-only audit verifying worker claims, test counts, wiring, `VERIFICATION.md` receipts, and `operator-words*.md` compliance against live disk and `HEAD` while holding all edits.

```text
@LocalPC @T3 Code @supervising-cockpit

Assume the locked project. Run a strict READ-ONLY ground-truth verification holding all code edits, commits, and launches until the operator approves.

Run 1 compound read-only check across:
1. `git branch --show-current`, `git status --short`, `git log --oneline -15`, and recent diffs vs claimed completed work.
2. Active `docs/reference/requirements/operator-words*.md` shards vs `.planning/{REQUIREMENTS.md,STATE.md}`, `VERIFICATION.md` (`status` + `covered_digest`), `state.validate --strict`, and `audit-open`.
3. Live test runner and CI wiring (confirming real execution, full-suite breadth, zero skipped regressions, and `receipt.headSha === HEAD`).
4. Global `t3_thread_list` (full IDs, active status, `t3_queue`) and any claimed vs actual `EXTERNAL` rows.

Open with `Verified against:` (exact files, commands, outputs, short `HEAD` SHA). List every unverified claim, stale receipt, unwired gate, failing check, and dropped prior-turn item BEFORE wins, separating Automatable Software from External / Operator Gates.

Done when: every contested claim is proved or disproved from live disk on `HEAD` with zero mutations executed.
```
