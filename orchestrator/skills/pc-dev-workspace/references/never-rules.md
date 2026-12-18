# Never Rules (PC Dev Workspace)

Owned by `pc-dev-workspace`. These guardrails apply alongside the standing `Skills` and `agent-harness` gates.

| Do not | Because |
| --- | --- |
| Probe `get_system_info` or spend more than `1` MCP call in a turn without new reason | The ultra-minimal 3-tool profile removes schema bloat and wasteful probes; declared tools in context already prove connectivity |
| Poll or re-check a dispatched job immediately after `run_command` returns its `job_id`, or back-to-back | The job has not produced meaningful output yet; keep the handle and collect it on the next wakeup |
| Claim Remote MCP is disconnected without checking declared `custom_mcp__*` tools | Connectors mount under hashed prefixes in both Chat and Task modes and are missed by shallow name scans |
| Use `git_*`, job quartet, GUI, browser, Obsidian, memory/prompt, or screenshot bridge tools | They are disabled by the ultra-minimal 3-tool profile; git belongs to the local harness or one batched `run_command` |
| Write dispatch scratch files outside the target repo `.cache/` | Workspace path guards reject out-of-workspace `run_command` inputs |
| Skip, paraphrase, or trim any substantive in-between operator follow-up | Rank-1 authority requires initial and in-between operator words captured verbatim and archived without loss |
| Pass raw Markdown/inline-code backticks inside PowerShell double-quoted strings (`"..."` / `@"..."@`) | PowerShell silently strips backticks or injects control characters, and the bridge blocks unsafe backtick double-quoting |
| Violate any harness Terms of Service (credential scraping, unauthorized API proxying, or externally creating Antigravity conversations) | Account security and strict ToS compliance are non-negotiable |
| Let a worker session run bulk multi-file reads/builds inline without subagents, or run past `150 min` / `>= 800` items / `>= 30` runs / `~200K` tokens without rotating | Causes context rot, forced lossy auto-compaction, and dropped requirements |
| Schedule supervision with `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator | Thread Hijack and Idle Trap on the live thread, and an orphaned schedule after rotation; use a Dedicated T3 Cron Supervisor |
| Omit `modelSelection` on `delegate_task`, `t3_thread_launch`, or `schedule_task` | Bulk lanes silently inherit the high-tier orchestrator model; resolve it from `orchestrator_capabilities` |
| Let a subagent lane run `25` minutes with no output and never inspect or steer it | One silent lane wedges the whole wave; apply the `25 min` stall watchdog |
| Accept a completion report while `Blocked` / `PARTIAL` / `STUB` / `DEFERRED` markers remain | Silent-block regression: the milestone is not done and the marker must block `DONE` |
| Trust `RESULT.md` self-reports without a local read-only verifier checking `git diff`, test exit codes, and full-resolution visual outputs (the orchestrator reviews evidence and spot-checks `1-2` images) | Worker summaries routinely miss visual defects or partial-win gaps |
| Call `delegate_task`, `create_threads`, `t3_worktree_status`, or `t3_worktree_handoff` from an external MCP orchestrator | Those tools act as a T3 thread and are thread-bound; external calls return an error even when the tool appears in `tools/list` |
| Force-stop a T3 thread, or run a T3 swarm lane on Antigravity, without an explicit operator decision | Force-stop can kill the agent process, and Antigravity is interactive/single-user only under its ToS |
| Copy live T3 environment/project/thread IDs, T3 Connect URLs, machine hostnames, or private `--model` flags into tracked files | The privacy scan covers every tracked file; use `<environment-id>`, `<project-id>`, and `provider/model#variant` placeholders |
| Poll `t3_thread_wait` back-to-back, or run both a T3 read and a duplicated Remote MCP check in one wakeup | Wait already returns `next`/timeout state; duplicate checks double cost without new evidence |
| Rotate by hunting or killing PIDs before trying the cockpit launch/interrupt path | T3 and OpenCode expose clean interrupt/relaunch semantics; PID kills are a last-resort recovery step |
| Push a dirty or unreceipted Drive sync, or leave `results/`/`snapshots/` bundles without `_COMPLETE.json` | `code/` requires a clean-tree `_DRIVE_SYNC_RECEIPT.json` receipt (dirty only with explicit `--allow-dirty`), bundles upload `_COMPLETE.json` last, and a bundle missing `_COMPLETE.json` is incomplete until verified |
| Run concurrent `rclone` uploads from machines against one cloud account, or omit `--drive-stop-on-upload-limit` | Local OS-temp locks protect one host only; route all writes sequentially through ONE designated sync host and stop at the per-user upload limit |
| Run bare `rclone dedupe` (its default interactive mode deletes identical copies without prompting) | Use read-only `rclone dedupe --dedupe-mode list` when auditing drift; run any mutating mode only after `--dry-run` review and explicit operator confirmation |
| Treat `rateLimitExceeded`, `userRateLimitExceeded`, and `invalid_grant` as one generic failure | Classify 3-way: migrate to a dedicated OAuth `client_id` for shared-quota `rateLimitExceeded`, stop via `--drive-stop-on-upload-limit` and cool down single-flight for `userRateLimitExceeded` / 750 GB/day caps, and escalate `rclone config reconnect` for `invalid_grant` / OAuth expiry |
| Leave `snapshots/` empty after a major milestone | Cut an immutable `snapshots/YYYY-MM-DD-<milestone>/` archive at every major release or milestone closeout and upload its `_COMPLETE.json` last |
| Repeat a failed batched `400` turn or wait for auto-compaction to choose rotation | Advance with one single non-batched call or rotate cleanly; `SESSION_COMPACTED` already means rotate now |
| Let a lane run without an independent adversarial verifier or accept a mocked proxy as `DONE` | The verifier catches vacuous tests and partial wins; substitution is `PARTIAL` until operator sign-off |
| Blame user footage, datasets, or hardware from a worker summary without raw artifact inspection | The Never-Blame-Input rule requires dimensions, checksums, decode/raw values, or device logs before claiming an input defect |
| Default runtime proof to the local host when remote GPU hosts are declared, or accept silent CPU fallback | Target-Host Runtime Proof inspects `runtimeProof.hosts`/Compute Lease, linked GPU/CUDA/TRT runtimes, and non-zero utilization; fail closed on `RUNTIME_CPU_FALLBACK` and `RUNTIME_PROOF_MISSING_HOST` |
| Re-report the same `VIOLATION` for 2+ consecutive turns or approve clicks one by one | Record `session-record --violation <code>` (`VIOLATION_ESCALATION_REQUIRED`) and dispatch a bounded cleanup worker; use `Always allow` Turn 1, `<= 20`-line handoffs, and `<= 12-15`-line replies |
