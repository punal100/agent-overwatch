# OpenCode Subagents, Research & Steering Playbook

Owned by `opencode-agent`. Load `pc-dev-workspace` plus the standing `Skills` before delegating or steering.

## Dual-Harness Pairing, Planning, Research & Audit

- **Role beyond writer:** even when Antigravity is the primary writer, pair OpenCode for planning, external research verification (Context7, primary docs, papers, forums), adversarial auditing, and independent cross-checking of diffs, logs, and visual outputs.
- **Single-writer safety:** only one writer may edit a shared working tree at a time. Keep companion lanes read-only or isolate work in separate `git worktree` checkouts (`-w`), then merge in the order the `Main Coordinator Session` declares.
- **Default asymmetry & operator override:** Antigravity primary -> almost always pair OpenCode alongside; OpenCode primary -> pair Antigravity selectively or rarely when its distinct strengths add value. The operator may override to `single-harness` or `dual-harness` at any time.
- **Strict Thin-Coordinator:** primary `build` delegates multi-file scouting (`> 2` files) and external research to `@explore` / `.opencode/agents/explorer.md` (`2-4` parallel), implementation slices to `@implementer` / `general` (or isolated `-w` worktrees), and read-only verification (`edit: deny`) to `@verifier`. OpenCode v2 removed `@scout`. Never solo-code implementation or cleanup slices in the main thread.
- **Worker return contract:** every delegated slice returns a `<= 15`-bullet summary, `RESEARCH_EVIDENCE` (primary docs / Context7 / search citations) or an explicit `RESEARCH_NEEDED:` block, plus before/after performance measurements whenever runtime or compute paths change.

## Context7 & Research Verification in OpenCode v2

- Configure Context7 via `opencode plugin add @upstash/context7-opencode` or `mcp.servers` in `opencode.json`.
- Use `resolve-library-id` -> `query-docs` (replacing legacy `get-library-docs`). Because spawned subagents may not inherit project-scoped MCP servers, fall back to the installed `ctx7` CLI (`ctx7 library <name> <query>` -> `ctx7 docs <libraryId> <query> [--language ...] [--json]`, never `npx --yes`) or local `--help`/headers.
- Tag findings `HIGH` (Context7 / local installed source / version-pinned vendor docs), `MEDIUM` (corroborated GitHub issues/papers), or `LOW` (blogs/memory - verify before shipping).
- Guard against the 4 pitfalls (configuration scope blindness, deprecated features, negative claims without evidence, single-source reliance). If a provider or runtime lacks search, emit `RESEARCH_NEEDED` instead of fabricating URLs or signatures.

## 11-Scenario CLI Steering

Canonical list: [`orchestrator/workflows/recovery-playbooks.md`](../../../workflows/recovery-playbooks.md). Direct-daemon CLI variants are LEGACY - Non-T3 only; inside T3 Code use `t3_thread_*` and the owning T3 role skill (see [`legacy-tools.md`](../../../../docs/reference/cli/legacy-tools.md)).

1. **Thrashing:** `< 3` tries and clean context -> `run -s <id>` with exact root cause and `git checkout -- <bad-file>`; `>= 3` tries -> reset bad hunks and launch a fresh session.
2. **Local brute-force / missed clue:** research docs externally, then `run -s <id>` citing the exact log warning and canonical versioned fix, with ordering hacks reverted.
3. **`/goal` rule drift:** revert frozen-file edits and restored thresholds, then immediately launch a fresh session.
4. **Partial win / yak-shave:** revert out-of-scope edits; dispatch a delta-only prompt (`run -s <id>` if context `< 100K`, else fresh session) for remaining gates.
5. **Abrupt stop / crash:** inspect `service status`, orphaned PIDs, disk headroom, `git diff`, and `opencode.log`; check `/api/session/active` for a lingering turn, interrupt it (`opencode api POST /api/session/<id>/interrupt`) before launching any replacement, then resume `-s <id>` on transient drops if the diff is clean, rotate on overflow, or pause and alert the operator on hard blockers.
6. **Colliding duplicate:** interrupt the repo-scoped duplicate, verify it stopped, and resolve duplicate writers with `opencode-ctl.mjs dedup --repo <path>` before spawning one keeper.
7. **Fidelity substitution / stale Drive handoff:** mark the substituted artifact `PARTIAL`, name the proxy, and refresh Drive via clean-tree `drive-code-sync.mjs` before continuing; never mark `DONE`.
8. **Missed rotation, hijacked thread, or orphaned schedule:** discover via `t3_thread_list`, use the Dedicated T3 Cron Supervisor, and rotate via `_handoff/HANDOFF.md` + successor launch.
9. **Early auto-compaction:** treat `SESSION_COMPACTED` as immediate rotation even below `150m`/`800`/`30`; never bare-retry a compacted turn.
10. **Stale `t3_queue` callbacks:** follow sole-owner `t3-code-agent` steer and safe `t3_queue` drain rules before `settle` (`STALE_QUEUE_CALLBACKS`).
11. **Provider-blip hysteresis:** verify `orchestrator_capabilities` and spend 1 clean retry before failing `bulk tier` to `high-reasoning tier`; never log unverified outages.

## Queue & Steering Interface

- When T3 Code owns the session, follow sole-owner `t3-code-agent` rules for `mode: "steer"` and safe `t3_queue` classification/drain instead of duplicating them here; keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry and clear via `session-record --queued-stale 0` only after evidence in `_handoff/HANDOFF.md`.
- Inside T3 Code prefer event-driven `delegate_task` with linked `parentThreadId` and completion callbacks over `360s` timer polling, pin `projectId` on single-project `t3_thread_list(projectId=..., includeSubagents=true)` calls, and resolve tiers via `overwatch.mjs models --tier <tier> --json` (5 tiers incl `cron`, local `.agent-harness.local.json`).
- All normal verification runs through `agent-harness` gates (`overwatch.mjs verify`, `audit`, `doctor`, tests) before any step is marked done.
- Confirm successor `running` via `t3_thread_list` (`session-record --successor-running true`, `SUCCESSOR_NOT_RUNNING`) before settle, escalate 2-turn `VIOLATION` (`session-record --violation <code>`, `VIOLATION_ESCALATION_REQUIRED`) to a bounded cleanup worker, keep `<= 12-15`-line replies with `Always allow` Turn 1 + `<= 20`-line handoffs, and verify target-host runtime proof + never-blame-input raw artifacts + cold-start launchability on release claims.
