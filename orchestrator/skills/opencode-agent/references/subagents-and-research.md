# OpenCode Subagents, Research & Steering Playbook

Owned by `opencode-agent`. Load `pc-dev-workspace` plus the standing Skills before delegating or steering.

## Dual-Harness Pairing, Planning, Research & Audit

- **Role beyond writer:** even when Antigravity is primary writer, pair OpenCode for planning, research verification (Context7, primary docs, papers, forums), adversarial auditing, and cross-checking of diffs, logs, and visual outputs.
- **Single-writer safety:** only one writer may edit a shared working tree. Keep companion lanes read-only or isolate work in separate `git worktree` checkouts (`-w`), then merge in the order the `Main Coordinator Session` declares. Cap parallel feature worktrees at <=3 disjoint domain/vertical slices with single-owner hotspot config files (`package.json`, `CMakeLists.txt`, schemas), dependency-ordered sequential merges, separate frontend/backend build locks, and clean `.cache/briefs/`.
- **Default asymmetry & operator override:** Antigravity primary -> almost always pair OpenCode alongside; OpenCode primary -> pair Antigravity selectively or rarely when its distinct strengths add value. The operator may override to `single-harness` or `dual-harness` anytime.
- **Strict Thin-Coordinator:** primary `build` delegates multi-file scouting (`> 2` files) and external research to `@explore` / `.opencode/agents/explorer.md` (`2-4` parallel), implementation slices to `@implementer` / `general` (or isolated `-w` worktrees), and read-only verification (`edit: deny`) to `@verifier`. OpenCode v2 removed `@scout`. Never solo-code implementation or cleanup slices in the main thread.
- **Worker return contract:** every delegated slice returns a `<= 15`-bullet summary, `RESEARCH_EVIDENCE` (primary docs / Context7 / search citations) or an explicit `RESEARCH_NEEDED:` block, plus before/after performance measurements whenever runtime or compute paths change.

## Context7 & Research Verification in OpenCode v2

- Configure Context7 via `opencode plugin add @upstash/context7-opencode` or `mcp.servers` in `opencode.json`.
- Use `resolve-library-id` -> `query-docs` (replacing legacy `get-library-docs`). Because spawned subagents may not inherit project-scoped MCP servers, fall back to the installed `ctx7` CLI (`ctx7 library <name> <query>` -> `ctx7 docs <libraryId> <query> [--language ...] [--json]`, never `npx --yes`) or local `--help`/headers.
- Tag findings `HIGH` (Context7 / local installed source / version-pinned vendor docs), `MEDIUM` (corroborated GitHub issues/papers), or `LOW` (blogs/memory - verify before shipping).
- Guard against the 4 pitfalls (configuration scope blindness, deprecated features, negative claims without evidence, single-source reliance). If a provider or runtime lacks search, emit `RESEARCH_NEEDED` instead of fabricating URLs or signatures.

## 11-Scenario CLI Steering

Canonical list: [`orchestrator/workflows/recovery-playbooks.md`](../../../workflows/recovery-playbooks.md). Direct-daemon CLI variants are LEGACY - Non-T3 only; inside T3 Code use `t3_thread_*` and the owning T3 skill.

1. **Thrashing:** `< 3` tries and clean context -> `run -s <id>` with exact root cause and `git checkout -- <bad-file>`; `>= 3` tries -> reset bad hunks and launch a fresh session.
2. **Local brute-force / missed clue:** research docs externally, then `run -s <id>` citing the exact log warning and canonical versioned fix, with ordering hacks reverted.
3. **`/goal` rule drift:** revert frozen-file edits and restored thresholds, then immediately launch a fresh session.
4. **Partial win / yak-shave:** revert out-of-scope edits; dispatch a delta-only prompt (`run -s <id>` if context `< 100K`, else fresh session) for remaining gates.
5. **Abrupt stop / crash:** inspect `service status`, orphaned PIDs, disk headroom, `git diff`, and `opencode.log`; check `/api/session/active` for a lingering turn, interrupt it (`opencode api POST /api/session/<id>/interrupt`) before launching any replacement, then resume `-s <id>` on transient drops if the diff is clean, rotate on overflow, or pause and alert the operator on hard blockers.
6. **Colliding duplicate:** interrupt the repo-scoped duplicate, verify it stopped, and resolve duplicate writers before spawning one keeper.
7. **Fidelity substitution / stale Drive handoff:** mark the substituted artifact `PARTIAL`, name the proxy, and refresh one-way git-whitelisted Drive `code/` sync before continuing; never mark `DONE`.
8. **Missed rotation, hijacked thread, or orphaned schedule:** discover via `t3_thread_list`, use an opt-in Dedicated T3 Cron Supervisor (20m cron OFF by default: opt-in unattended/overnight only, never auto-schedule), and rotate via `_handoff/HANDOFF.md` + successor launch only after draining active wave first and confirming successor running before settle (no mid-wave rotation while child workers are running). Ignore false-positive `SESSION_ROTATION_REQUIRED`/`RESEARCH_STALE` from frozen local telemetry when no session is active; zero `Start-Sleep`/`t3_thread_wait` polling loops.
9. **Early auto-compaction:** treat `SESSION_COMPACTED` as immediate rotation even below `150m`/`800`/`30` (drain active wave first, confirm successor running before settle); never bare-retry a compacted turn.
10. **Stale `t3_queue` callbacks:** follow sole-owner `t3-code-agent` steer and safe `t3_queue` drain rules before `settle` (`STALE_QUEUE_CALLBACKS`).
11. **Provider-blip hysteresis:** verify `orchestrator_capabilities` and spend 1 clean retry before failing `bulk tier` to `high-reasoning tier`; never log unverified outages; keep providers enabled and never guess models.

## Queue & Steering Interface

- When T3 Code owns the session, follow sole-owner `t3-code-agent` rules for `mode: "steer"` and safe `t3_queue` classification/drain instead of duplicating them here; keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry and clear stale telemetry only after evidence in `_handoff/HANDOFF.md`.
- Inside T3 Code prefer event-driven `delegate_task` with linked `parentThreadId` and completion callbacks over `360s` timer polling, pin `projectId` on single-project `t3_thread_list(projectId=..., includeSubagents=true)` calls, and resolve `modelSelection` from live `orchestrator_capabilities` or local gitignored model-tier config (fifth `cron` tier; keep providers enabled, never guess models).
- **Lean Fast-Ship gates:** routine inner loop <5s (`git diff --check`, privacy scan, targeted tests, verbatim `operator-words.md`); heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans only on milestone/release gates; skip per-branch read-only verifiers on <=5 files, doc/comment-only changes, conflict syncs, and R2+ fixups; merge on green compiled/targeted tests and run ONE task-first L3 milestone/release/UI pass blocking ONLY on functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts (never comments or doc phrasing). Fresh artifacts stay content-anchored (tracked-source mtime <= binary mtime via `git ls-files` excluding generated build manifests plus `.cache/build-stamp.json` input tree/dirty hash and artifact SHA-256; never walk gitignored paths or stamp only HEAD SHA). Keep static rules first at the top of prompts/templates with volatile timestamps/counters out of prompt prefixes (KV-cache prefix stability), and treat `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` markers as blocking done.
- Run normal verification commands (tests plus milestone/release audit/doctor checks) before any step is marked done; confirm successor `running` via `t3_thread_list` (`SUCCESSOR_NOT_RUNNING`) before settle, escalate 2-turn `VIOLATION` (`VIOLATION_ESCALATION_REQUIRED`) to a bounded cleanup worker, keep `<= 12-15`-line replies with `Always allow` Turn 1 + `<= 20`-line handoffs, keep `operator-words.md` human-only verbatim, keep privacy leaks/personal paths out of tracked files, and verify target-host runtime proof (`runtimeProof.hosts`, fail closed on `RUNTIME_CPU_FALLBACK`) + never-blame-input raw artifacts + cold-start launchability (bootstrap + live server + fresh UI/output) on release claims.
