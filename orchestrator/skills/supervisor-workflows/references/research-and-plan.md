# Research & Plan

Use when a blocker, unverified API, architecture choice, or multi-file milestone needs external research before implementation. Load the standing `Skills` (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`) first.

## Procedure

1. State the exact question and target version from `package.json`, lockfile, or installed headers before searching. Read live `operator-words.md`, `GOAL.md`, `TODO.md`, and active roadmaps to anchor the plan in verified requirements.
2. Run bounded external research: Context7 (`resolve-library-id` -> `query-docs`), official version-pinned docs, release notes, papers, issue trackers, and forums. Record each finding with `Target Version`, `Confidence` (`HIGH`/`MEDIUM`/`LOW`), `Sources`, and pitfalls or don't-hand-roll notes.
3. Guard against configuration-scope blindness, deprecated features, negative claims without evidence, and single-source reliance. If search is unavailable, emit explicit `RESEARCH_NEEDED:` questions instead of inventing answers.
4. Write the plan into durable artifacts (`research/<topic>/` or the owning `docs/` page) with acceptance criteria, verification commands, and open questions. Keep the plan modular; never bloat `INDEX` or a single monolithic doc with research logs.
5. Decompose into scoped lanes with explicit `modelSelection`, isolated worktrees, and one writer per worktree. Delegate implementation and cleanup slices rather than solo-coding in the main session.
6. Record `RESEARCH_EVIDENCE` in worker slices and require before/after performance measurements whenever runtime or compute paths change.

## Gates

- Open the report with `Verified against:` naming the live repo, docs, and sources checked.
- Enforce `agent-harness` gates before planning is called done: tests, `overwatch.mjs verify`, `overwatch.mjs audit`, and strict Diataxis checks for docs.
- Steer the active main session or any active timer-loop thread(s) with `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"`); use `queue`/`restart` only when intentionally queueing or restarting, and never use `mode: "steer"` for initial `t3_thread_launch`/worker launches.
- Before `settle`/archiving/rotating, inspect `t3_queue` entries (message + `targetRunId`) and classify callbacks as handled-callback/stale/duplicate vs live/unhandled. Safely cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or cancel live/unhandled/mid-flight work, promote still-needed follow-ups to the live successor, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.
- Never seed AI prose or plan walls into `docs/reference/requirements/operator-words.md`.
