# T3 Payload, Rotation & Verifier Gates

Owned by `t3-code-agent`. Load the standing `Skills` (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`, `supervisor-workflows`, `web-session-handoff`) before applying these gates.

## Mechanical Self-Rotation

- **Hard cutoffs:** `>= 150` minutes, `>= 800` context items, `>= 30` supervisor runs, `~200K` active tokens, or early auto-compaction (`SESSION_COMPACTED` from `session-record --compacted true`). At any breach: stop dispatching, commit cleanly with all gates green, write a `<= 40`-line `_handoff/HANDOFF.md`, `t3_thread_launch` the successor with explicit `modelSelection`, confirm successor `running` via `t3_thread_list` and record `session-record --successor-running true` before settle (`SUCCESSOR_NOT_RUNNING` warns; no 0-active-session gap), settle the predecessor, and record the successor id.
- `SESSION_COMPACTED` triggers immediate rotation even below the cutoffs and fails `wakeup --strict`.
- Pre-rotation checks include the Drive integrity gate: raw `.md` `INDEX.md` + mandatory `docs/` verified by `drive-code-sync.mjs --audit-workspace`, clean-tree `_DRIVE_SYNC_RECEIPT.json`, `DRIVE_CODE_MIDWAVE_LAG` as advisory when clean `< 6h` escalating to `DRIVE_CODE_STALE_HEAD` at `>= 6h` and `DRIVE_CODE_RECEIPT_STALE` at `>= 24h`, atomic `_COMPLETE.json` markers, single-host `rclone` with `--drive-stop-on-upload-limit`, read-only `rclone dedupe --dedupe-mode list`, and 3-way Drive error classification (`rateLimitExceeded`, `userRateLimitExceeded`, `invalid_grant`).
- Never rotate over uncommitted work; never wait for auto-compaction to decide a rotation.
- `session-record` merges telemetry (`startedAt`/`ageMin`, `itemCount`, `runCount`, `--cron-runs <n>`, `--cron-items <n>`, workers, research/rotation timestamps, cron role, `--compacted <true|false>`, `--queued-stale <n>`, `--successor-running <true|false>`, `--violation <code>`); `wakeup --json` reports `sessionHealth.rotationDue`, `compacted`, `queuedStaleCount`, `SESSION_COMPACTED`, `STALE_QUEUE_CALLBACKS`, `CRON_ROTATION_DUE` at `>= 100` runs or `>= 1,500` items, `SUCCESSOR_NOT_RUNNING`, and `VIOLATION_ESCALATION_REQUIRED` at violation streak `>= 2`. Keep `overwatch.mjs archive` for living-doc bloat, `overwatch-*` role skills synced via `agent-overwatch skills sync`, and `duplicate-skill-dirs` at zero.

## Explicit Model Selection & Split-by-Audit-Type Routing

- Every `t3_thread_launch`, `delegate_task`, and `schedule_task` resolves `modelSelection` via `node scripts/agent/overwatch.mjs models --repo . --tier <orchestrator|bulk|verifier-high|verifier-bulk|cron> --json` with local overrides in gitignored `.agent-harness.local.json`; a missing catalog entry stops as "catalog unavailable" instead of inventing a provider/model or falling back to a hidden default. The fifth `cron` tier runs routine 20m read-only sweeps; event-driven `delegate_task` with linked `parentThreadId` and completion callbacks replaces disconnected top-level `t3_thread_launch` plus `sleep`/timer polling (`360s` timers). Quota-lock cleanly to one provider via `models --repo . --lock-tier <bulk|...>` / `--provider-override <spec>` / `--unlock` without stray defaults while keeping providers enabled.
- High-reasoning tier: the orchestrator plus all visual/UI audits, doc-alignment/Diataxis audits, and milestone/release code audits; these MUST run on an independent **Read-Only high-reasoning tier auditor**.
- Bulk tier: implementers and mechanical per-slice build/test verifiers, escalating Round-2+ math/CUDA/geometry/concurrency bugs to the high-reasoning tier.
- Cheapest verified tier: read-only scouts.
- **Provider-Blip Hysteresis:** verify `orchestrator_capabilities` and spend one clean retry before failing `bulk tier` lanes over to the `high-reasoning tier`; never write unverified transient outage claims into `_handoff/HANDOFF.md`.

## Thin-Coordinator, Parallel Floor & Watchdog

- Strict Thin-Coordinator enforcement: delegate every implementation and cleanup slice (including late cleanup phases) to a scoped writer; never solo-code in the main session.
- Worker slices return `RESEARCH_EVIDENCE` or an explicit `RESEARCH_NEEDED:` block, plus before/after performance measurements on runtime/compute changes.
- Fan out `2-4` disjoint worktrees (`2-4` read-only scouts plus `<= 1` writer per worktree); cap bulk-worker slices to `30-45` min with explicit contracts and targeted inner tests.
- Every lane carries a `25 min` stall watchdog: at `25` minutes with no new commit, message, or log line, `t3_thread_read` it, steer once via `t3_thread_send` explicit `mode: "steer"` (default for active timer-loop thread(s); `queue`/`restart` only when intentionally queueing or restarting), and relaunch from the last clean commit if the next `25` minutes are also silent. Never let one run `90` minutes unnoticed.
- Preserve off-OS-drive caches across threads/worktrees: `SCCACHE_DIR`, `RUSTC_WRAPPER`, `CMAKE_*_COMPILER_LAUNCHER`, `GRADLE_USER_HOME`, `CARGO_TARGET_DIR`, and `GOCACHE`.
- **GPU queue hygiene:** on a broken binary, halt queued GPU runs immediately and keep the next GPU job pre-staged to avoid idle GPU waste.
- While the top blocker is `>= 90` minutes old (`researchStale`), spend one bounded research action per wakeup and record the cited finding.

## Hard Governance `VIOLATION` List

- `> 20m` Dedicated T3 Cron Supervisor intervals (for example a `1h` `everyMs` setting; the T3 default and ceiling is `20 minutes` / `everyMs: 1200000`).
- Visual/UI audits, doc-alignment/Diataxis audits, or milestone/release code audits routed to the bulk tier.
- Missing explicit `modelSelection` on bulk workers.
- `>= 25m` stalled threads left unread, unsteered, or unrelaunched.
- Dirty or unreceipted Drive syncs: uncommitted edits labeled as committed `HEAD`, missing/stale `_DRIVE_SYNC_RECEIPT.json`, or bundles missing atomic `_COMPLETE.json`.
- Same `VIOLATION` repeated across 2 consecutive turns (for example `DRIVE_NON_MARKDOWN_DOC`, `CRON_ROTATION_DUE`, or stale `research/`) left un-escalated instead of dispatching a bounded cleanup worker with `session-record --violation <code>` (`VIOLATION_ESCALATION_REQUIRED`).

## Payload & Compaction Caps

- Stage detailed briefs in `.cache/briefs/<lane>.md` and send only a `<= 500`-char pointer; keep launch/steer/delegate/schedule messages `< 1,500` chars and `/goal` objectives `< 4,000` chars (a strict harness rejects longer objectives at `itemCount: 4`); emit at most `1-2` T3 MCP calls per planner step.
- Keep delta-only supervision replies `<= 12-15` lines, use `Always allow` on Turn 1, and keep handoffs `<= 20` lines to prevent `100+`-click approval churn and early context rot.
- Antigravity `>= 1.5.26` lazy `call_mcp_tool` fails mid-stream with `400 INVALID_ARGUMENT` on `5,000-11,000`-char args (`pingdotgg/t3code#51506`, `#53720`) and becomes sticky after auto-compaction on batched `t3-code` calls. Never bare-retry a failed batched `400` turn; advance with one single non-batched call or rotate cleanly.

## Fidelity & Verifier Gates

- **Anti-Substitution Fidelity Gate:** a procedural render, placeholder model, mocked service, trimmed dataset, synthetic fixture, or upscaled image is `PARTIAL`, never `DONE`; name the exact substitution and block completion until operator sign-off.
- **Zero-Silent-Block Gate:** every `Blocked`, `PARTIAL`, `STUB`, or `DEFERRED` marker from requirement rows, `TODO.md`, or `_handoff/HANDOFF.md` surfaces through `requirementBlockAudit` and blocks completion; hiding a marker is a hard `BLOCK`.
- **Three verifier gates:** independent read-only verifiers (`edit: deny`) apply the Omission Audit (cross-check changed areas against `operator-words.md` and pinned version/prerequisite manifests for missing items, not just diff lines), the Wiring & Default-Path Check (live production wiring with no unmounted or tree-shaken dead code; operator-mandated production features must default ON once verified rather than parked behind `default = false` or a legacy dual-path unless the operator explicitly asked for opt-in; require default-path non-mocked E2E proof plus at least one non-mocked E2E enablement test for explicitly opt-in default-OFF guards), and the Fresh-Artifact Check (tested binaries/artifacts built after the latest patch commit). Add Target-Host Runtime Proof (declared `runtimeProof.hosts`/Compute Lease, linked GPU/CUDA/TRT runtimes, non-zero utilization; fail closed on silent CPU fallback codes `RUNTIME_PROOF_MISSING`, `RUNTIME_PROOF_INVALID`, `RUNTIME_PROOF_MISSING_HOST`, `RUNTIME_PROOF_STALE`, `RUNTIME_ACCELERATOR_UNLINKED`, `RUNTIME_GPU_IDLE`, `RUNTIME_CPU_FALLBACK`), Never-Blame-Input raw artifact inspection (dimensions, checksums, decode/raw values, device logs), and Cold-Start Launchability (automated weight/prerequisite bootstrap, live server startup, fresh rendered UI/output artifacts uploaded, not just green unit tests).
- **Read-only verifier launch:** use `role: "review"`, `interactionMode: "plan"`, and prompt-level `edit: deny` for read-only verifiers instead of approval prompts; omit `runtimeMode` on `delegate_task` and `t3_thread_launch` successors so children inherit full-access with no approval popups, using full-access inheritance instead of `runtimeMode: "approval-required"` on delegated tasks.
- **4-Stage Adversarial Audit:** `overwatch.mjs audit --repo .` covers privacy/hygiene/manifest integrity, `hardcodes`, strict Diataxis, and `invariants`; pair with deterministic property-based tests.
- **3-Stage Performance & Hardware Utilization:** measured baseline profiling, removal of algorithmic/parallelization/I/O/GPU bottlenecks, and empirical before/after proof with zero guardrail regression.
- **UI/UX & Diataxis:** first-time-user clarity with actionable errors, empirical walkthroughs against `clig.dev`/WCAG/community feedback, and strict quadrant indexing in `docs/README.md`.
- **`agent-harness` gates:** `overwatch.mjs verify`, `overwatch.mjs audit --stage all --strict`, `overwatch.mjs doctor --redact-paths --strict`, and tests must pass before any completion claim.

## Never

- Never let a worker session run bulk multi-file reads/builds inline without subagents, or run past the rotation cutoffs.
- Never omit `modelSelection` or schedule supervision with `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator.
- Never force-stop a thread or run a T3 swarm lane on Antigravity without explicit operator approval.
- Never copy real environment/project/thread IDs, T3 Connect URLs, hostnames, or private `--model` flags into tracked files.
- Never push a dirty or unreceipted Drive sync, run bare `rclone dedupe`, or merge Drive error classes.
- Never accept a `DONE` report while a lower-fidelity substitution or a `Blocked`/`PARTIAL`/`STUB`/`DEFERRED` marker remains.
