# Research & Plan

Load standing `Skills` and follow `t3-code-agent` for `mode: "steer"` and safe `t3_queue` drain rules, keeping `agent-harness` gates loaded.

- State the exact question and target version from `package.json`, lockfile, or installed headers; read live `operator-words.md`, `GOAL.md`, `TODO.md`, and active roadmaps.
- Research primary sources: Context7 (`resolve-library-id` -> `query-docs`), official version-pinned docs, release notes, papers, issue trackers, and forums; record `Target Version`, `Confidence` (`HIGH`/`MEDIUM`/`LOW`), `Sources`, and pitfalls.
- Guard against configuration-scope blindness, deprecated features, negative claims without evidence, and single-source reliance; emit explicit `RESEARCH_NEEDED:` questions when search is unavailable.
- Write the plan into durable modular artifacts (`research/<topic>/` or owning `docs/`) with acceptance criteria, verification commands, and open questions; avoid bloating raw `.md` `INDEX.md` or monolithic docs.
- Decompose lanes with explicit `modelSelection` from `overwatch.mjs models --repo . --tier <orchestrator|bulk|verifier-high|verifier-bulk|cron> --json`, `.agent-harness.local.json` overrides, isolated worktrees, and one writer per worktree.
- Use event-driven `delegate_task` (`parentThreadId` + callbacks) instead of disconnected `t3_thread_launch`/`360s` timer polling, pin `projectId` on `t3_thread_list(projectId=..., includeSubagents=true)` in a single-project chat, and require `RESEARCH_EVIDENCE` plus before/after performance measurements on runtime changes.
- Open with `Verified against:` naming live repo, docs, and sources checked; enforce `agent-harness` gates (tests, `overwatch.mjs verify`, `overwatch.mjs audit`, strict Diataxis); verify raw `.md` `INDEX.md` + `docs/` via `drive-code-sync.mjs --audit-workspace` and `DRIVE_CODE_MIDWAVE_LAG`/`DRIVE_CODE_STALE_HEAD`/`DRIVE_CODE_RECEIPT_STALE` tiers.
- Steer through sole-owner `t3-code-agent` rules, keep the main session a Thin Coordinator, keep AI prose out of `docs/reference/requirements/operator-words.md`, run `overwatch.mjs archive` before bloat, sync `overwatch-*` skills, resolve `duplicate-skill-dirs`, and keep unchanged status delta-only `<= 12` lines.
