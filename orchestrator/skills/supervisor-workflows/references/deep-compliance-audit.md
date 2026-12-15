# Deep Compliance & Omission Audit

Use on the `high-reasoning tier` as an interactive deep audit companion to scheduled runs. Load the standing `Skills` (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`) first.

## Procedure

1. Open with `Verified against:` plus concrete `file:line` gaps found from live evidence. Do not accept a worker summary or a prior audit finding on faith.
2. Apply the **Omission Audit**: cross-check changed areas against `docs/reference/requirements/operator-words.md` and pinned version/prerequisite manifests for missing items, not just diff lines. Flag silently deferred, blocked, or ignored requirements.
3. Verify research evidence: worker slices must return `RESEARCH_EVIDENCE` or an explicit `RESEARCH_NEEDED:` block, plus before/after performance measurements whenever runtime or compute paths change. Confirm the citations support the claim.
4. Apply the **Wiring & Default-Path Check**: confirm live production wiring with no unmounted or tree-shaken dead code, plus at least one non-mocked E2E enablement test for opt-in default-OFF guards. Confirm no mocked or synthetic proxy is marked `DONE`.
5. Apply the **Fresh-Artifact Check**: verify tested binaries and artifacts were built after the latest patch commit.
6. Check Drive and sync integrity: `_DRIVE_SYNC_RECEIPT.json` SHA against local `HEAD`, `--check-dedupe`, read-only `rclone dedupe --dedupe-mode list`, atomic `_COMPLETE.json` markers, and immutable `snapshots/`.
7. Verify zero duplicate spawns, mechanical rotation cutoffs (`>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens), and `SESSION_COMPACTED` early rotation.

## Steering & Queue Hygiene

- Report `Verified against:` plus gaps first, then steer the active T3 Code main session with `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"`) for the active main session or any active timer-loop thread(s); use `queue`/`restart` only when intentionally queueing or restarting, and never `mode: "steer"` on initial `t3_thread_launch`/worker launches.
- Before `settle`/archiving/rotating, inspect `t3_queue` entries (message + `targetRunId`) and classify callbacks as handled-callback/stale/duplicate vs live/unhandled work. Safely cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or cancel live/unhandled/mid-flight work, promote still-needed follow-ups to the live successor, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.

## Gates

- Every independent verifier applies Omission Audit, Wiring & Default-Path Check, Fresh-Artifact Check, and the Anti-Substitution Fidelity Gate, and reports `PASS` or `BLOCK` with `file:line` evidence.
- Enforce `agent-harness` gates from live evidence: tests, `overwatch.mjs verify`, `overwatch.mjs audit --stage all --strict`, and `overwatch.mjs doctor --redact-paths --strict`.
- Never route visual/UI, doc-alignment/Diataxis, or milestone/release code audits to the bulk tier.
