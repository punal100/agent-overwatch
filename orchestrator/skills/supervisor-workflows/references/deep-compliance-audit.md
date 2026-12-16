# Deep Compliance & Omission Audit

Load standing `Skills` and follow `t3-code-agent` for `mode: "steer"` and safe `t3_queue` drain rules, keeping `agent-harness` gates loaded. Run on the `high-reasoning tier`; open with `Verified against:` plus concrete `file:line` gaps from live evidence.

- **Omission Audit:** cross-check changed areas against `docs/reference/requirements/operator-words.md` and pinned manifests for missing items, not only diff lines; flag silently deferred or blocked requirements.
- **Research evidence:** workers return `RESEARCH_EVIDENCE` or `RESEARCH_NEEDED:` plus before/after performance measurements on runtime changes.
- **Wiring & Default-Path Check:** confirm live production wiring with no unmounted dead code, one non-mocked E2E enablement test for opt-in default-OFF guards, and no mocked or synthetic proxy marked `DONE`.
- **Fresh-Artifact Check:** confirm tested binaries and artifacts were built after the latest patch commit.
- **Drive integrity:** verify raw `.md` `INDEX.md`, `docs/`, `drive-code-sync.mjs --audit-workspace`, `_DRIVE_SYNC_RECEIPT.json` SHA vs local `HEAD`, `DRIVE_CODE_MIDWAVE_LAG` vs `DRIVE_CODE_STALE_HEAD`/`DRIVE_CODE_RECEIPT_STALE`, `--check-dedupe`, read-only `rclone dedupe --dedupe-mode list`, `_COMPLETE.json`, and immutable `snapshots/`.
- **Runtime parity:** zero duplicate spawns, resolved `modelSelection` across 5 tiers incl `cron` (`.agent-harness.local.json`), single-project `projectId` lock, event-driven `delegate_task` vs `360s` timer polling, rotation cutoffs, `SESSION_COMPACTED`, synced `overwatch-*` skills, `duplicate-skill-dirs`, `overwatch.mjs archive`, and delta-only `<= 12` lines when unchanged.
- Report gaps first, then steer through sole-owner `t3-code-agent` rules with at most one bounded action. Enforce `agent-harness` gates from live evidence: tests, `overwatch.mjs verify`, `overwatch.mjs audit --stage all --strict`, and `overwatch.mjs doctor --redact-paths --strict`. Run visual/UI, Diataxis, and milestone/release audits on the high-reasoning tier instead of bulk.
