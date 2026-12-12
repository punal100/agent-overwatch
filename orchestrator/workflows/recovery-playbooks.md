# 5-Scenario Preemptive & Reactive Recovery Playbooks

Concrete steering templates for the Web AI Orchestrator when a scheduled supervision wakeup detects trouble.

## Scenario 1 — Session Is Struggling / Thrashing (2+ Identical Failures)

- **When `< 3` tries & clean context (`< 120K` tokens) — In-Place Unblock:**
  ```text
  STOP blind retries on `<target>`. Root-cause diagnosis from your failing diff and error log:
  - Cause: `<exact API/type/config root cause>`
  - Action: Run `git checkout -- <dead_end_files>`, delegate a single-writer subagent to apply `<verified fix>`, and verify with `<exact test command>`.
  ```
- **When `>= 3` tries / poisoned stack-trace context — Clean Session Reset:**
  Discard broken uncommitted hunks, write a 25-line `_handoff/HANDOFF.md` recording what was ruled out and the verified fix path, and rotate immediately to a fresh session.

## Scenario 2 — Close to Answer, Glossing Over Clue & Brute-Forcing Locally

```text
Pause local trial-and-error on `<module>`. Look at `<exact warning/line>` in your own output:
- Upstream documentation (`<library>@<version>`): `<1-2 sentence verified rule & link>`
- Revert temporary workarounds (`setTimeout` / `!important` / lint suppression) in `<file:line>` and apply `<canonical fix>`.
```

## Scenario 3 — Drifting from `/goal` Requirements or Frozen Boundaries

```text
COURSE CORRECTION (P0): Your current diff violates `<REQ-ID>` (`<one-line requirement meaning>`) at `<file:line>`.
1. Immediately revert out-of-scope / frozen-file changes (`git checkout -- <files>`) and restore unmodified test thresholds.
2. Run `node scripts/agent/audit-guard.mjs --strict-diff` and confirm exit code 0.
3. Write `_handoff/HANDOFF.md` and rotate to a fresh Thin-Coordinator session so prior shortcut assumptions do not persist.
```

## Scenario 4 — Drifting from Last Prompt / Handoff Packet (Partial Win or Yak-Shave)

```text
Packet `<YYYY-MM-DD-NN-slug>` is NOT complete yet - independent audit found:
- Unclosed criterion: `<missing metric / visual defect / unrun command>`
- Out-of-scope edits to revert/stash: `<files>`
Stay strictly within `<target files>`, close the remaining criterion via a single-writer subagent, re-verify with a read-only verifier subagent, and only then update `RESULT.md`.
```

## Scenario 5 — Abrupt Error / Crash Stopping Work

1. **Triage first (read-only):** Inspect running processes (wedged build/test PIDs), system and project drive free space, `git status`, `git diff`, and last harness log error.
2. **Transient stream/API drop with valid partial diff:** Resume in-place summarizing the exact uncommitted files already on disk so work finishes without duplicating edits.
3. **Context overflow or corrupted tool loop:** Clean orphaned child test/build PIDs, preserve valid diff (or reset half-written file), write `_handoff/HANDOFF.md`, and start a fresh session.
4. **Hard external blocker (expired auth, provider outage, disk floor hit, dead UI host):** Write `_handoff/HANDOFF.md`, **pause or disable the recurring supervision schedule** (on Gemini Web, the recurring 1-hour schedule; or stop chaining on platforms that self-chain), and send the operator a 2-line actionable alert.
