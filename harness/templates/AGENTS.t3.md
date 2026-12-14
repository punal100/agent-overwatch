<!-- overwatch:managed:start version="1.3.5" -->
# Repository Instructions for Coding Agents (T3 Code Cockpit)

Standing governance instructions managed by Agent Overwatch for a **T3 Code** cockpit (`cockpit: "t3"`, `t3.mode: "mcp"`). `overwatch upgrade` atomically replaces only this delimited block and leaves 100% of project-owned sections outside the markers untouched.

## Every Session, in Order

1. Read `docs/reference/requirements/operator-words.md` **first** (Rank-1 authority: verbatim human operator directives outrank code, comments, and older docs).
2. Read `docs/progress/GOAL.md`, `docs/progress/TODO.md`, and `_handoff/HANDOFF.md` (if rotating in from a previous session).
3. Use native T3 Code threads, isolated git worktrees, `t3_thread_send`/`t3_thread_read`, `schedule_task`, and `watch_pull_request`. Keep one writer per worktree, parallel read-only scouts for multi-file exploration, and a read-only verifier (`edit: deny`) before declaring any slice done.
4. **Script-first context discipline:** Never dump whole large files into context:
   - `node scripts/agent/overwatch.mjs verify --repo .` — composite verification gate (`audit-guard`, `privacy-scan`, `doctor`, `agentScripts.test.mjs`, and configured `verifyHooks`)
   - `node scripts/agent/overwatch.mjs audit --repo .` — multi-stage adversarial audit (bug/hygiene/privacy, unnecessary hardcoded values, strict Diataxis docs, formal invariants)
   - `node scripts/agent/overwatch.mjs wakeup --repo . --json` — deterministic status sweep (T3 MCP mode, git/worktrees, disk headroom, audit summary, Drive lock/index, and the `sessionHealth` rotation meter)
   - `node scripts/agent/overwatch.mjs doctor --repo .` — environment, manifest, managed-block, and governance checks
   - `node scripts/agent/overwatch.mjs prompt --kind <web-schedule|web-instructions|web-handoff|cron-supervisor|orchestrator-goal|worker-slice|adversarial-verifier> [--repo .] [--json]` — canonical skill-anchored prompt for that role (`web-schedule` + `cron-supervisor` are the supervised-schedule pair; `web-instructions` is the vendor-neutral 3-rule custom instructions block; `web-handoff` is the mode-neutral manual Web session handoff prompt)
   - `node scripts/agent/overwatch.mjs session-record [--repo .]` — merges session telemetry (`started-at`/`ageMin`, `itemCount`, `runCount`, workers, research/rotation timestamps, cron role) into repo-local gitignored `.cache/overwatch-session.json`, feeding `wakeup`'s `sessionHealth` (`rotationDue`/`rotationReasons[]` for `age >= 150m`, `items >= 800`, and `runs >= 30`; `~200K` active token pressure is monitored via harness context usage before forced compaction)
   - `node scripts/agent/query-reqs.mjs <topic>` — ranked requirement & operator-quote search
   - `node scripts/agent/code-outline.mjs <file | --tokens-check>` — exact `start..end` symbol line ranges before bounded reads
   - `node scripts/agent/record-prompt.mjs --kind <operator|goal>` — verbatim operator directive & numbered `/goal` recorder (`15 KiB` active cap with hysteresis archiving)
   - `node scripts/agent/audit-guard.mjs [--staged] [--strict-diff]` — doc links, `15 KiB` cap, privacy/leak/encoding checks, `forbiddenHarnessTerms`, AI-packet guard, and diff hygiene
   - `node scripts/agent/privacy-scan.mjs [--json]` — tracked-tree privacy scanner honoring declarative `privacyAllow` rules while staying zero-tolerance on real usernames, hostnames, `*.t3.codes` URLs, secrets, and private router slugs
   - `node scripts/agent/t3-ctl.mjs <status|threads|launch|send|wait|read|interrupt|worktrees|env> --repo .` — host-local T3 CLI fallback with project/model/dirty-tree guards and `--plan` dry run
   - `node scripts/agent/swarm-plan.mjs --repo . --tasks <n> --phase <active|feature-complete|turn-end> --pressure <none|elevated|severe> --provider <id> --model <slug>` — deterministic dry-run swarm planner
   - `node scripts/agent/drive-code-sync.mjs --repo . --remote <name:subdir>` — git-whitelist one-way Drive sync (only when Drive sync is used)
5. Protect the OS drive & off-OS-drive build caches: keep system-drive free space `>= 25 GiB`, redirect heavy caches to gitignored scratch directories, preserve host cache env vars (`SCCACHE_DIR`, `RUSTC_WRAPPER`, `CMAKE_*_COMPILER_LAUNCHER`, `GRADLE_USER_HOME`, `CARGO_TARGET_DIR`, `GOCACHE`), and never delete OS-drive files without operator permission.

## Operator Words & Atomic Requirements Commit Gate (Priority #0)

- Record every genuine human directive (initial prompt AND substantive in-between follow-ups, corrections, `/btw` notes, and refinements) verbatim via `node scripts/agent/record-prompt.mjs --kind operator` into `docs/reference/requirements/operator-words.md`, and commit atomically as `docs(requirements): record P<NN> verbatim operator directive` before any code edit (or as the turn/milestone's first commit).
- Keep `operator-words.md` strictly human-only and under `15 KiB`; move completed/superseded entries verbatim into `operator-words-archive/` shards rather than trimming or summarizing.
- If `docs/reference/requirements/operator-words.md` is missing, stop and scaffold it before any work — never proceed without Rank-1 capture.
- **Zero magic numbers:** No magic number enters code or tests unless justified by documented invariants, calibration, or a named specification setting.

## Per-Session `/goal`, Subagent Isolation & Verification

- Open every dispatched or rotated thread with a scoped `/goal` (Objective, Target Worktree/Files, Hard Constraints, Evidence-Backed Completion Conditions).
- **Thin-Coordinator execution:** Delegate multi-file exploration (`> 2` files) to `2-4` parallel read-only scouts, keep `<= 1` scoped implementer per worktree, and run an independent read-only verifier (`edit: deny`) before marking work done.
- **Always-On Skeptical Research & Verification:** Treat training data and worker summaries as hypotheses; cross-check APIs, flags, research papers, and developer forums/issues against Context7 (`resolve-library-id` -> `query-docs`, or installed `ctx7` CLI — never `npx --yes`) and official docs (`HIGH` / `MEDIUM` / `LOW` confidence; emit `RESEARCH_NEEDED` if offline), and run an independent read-only adversarial audit (`edit: deny`) before merge or release.
- **Shared MCP & Free-Only Hierarchy:** Prefer T3 shared MCP servers (`context7` -> free-only search/fetch MCP) and check `t3_mcp_servers_read` early so an empty T3 MCP registry is caught before research/audit lanes run. Ban autonomous paid automation, billing/wallet, or monitor MCP tools; favor minimal free-only tool surfaces over 40+ tool bloat.
- **4-Stage Adversarial Audit:** Before landing changes, verify (1) bug/hygiene/privacy/manifest integrity, (2) zero unnecessary hardcoded values (`hardcodeAudit`), (3) strict Diataxis documentation structure (`tutorials/`, `how-to/`, `reference/`, `explanation/` indexed in `docs/README.md`), and (4) deterministic property-based tests & formal invariants.
- **3-Stage Performance & Hardware Utilization:** (1) Profile & locate real bottlenecks with baseline timings, (2) eliminate algorithmic, parallelization, I/O, and GPU bottlenecks, and (3) verify efficient hardware utilization with measured before/after benchmarks and zero regression.
- **Forum- & Guideline-Backed UI/UX Usability Proof:** Keep CLIs and interfaces clear for first-time users (everyday commands first, copy-paste examples, actionable errors stating what happened and the exact next command, zero cryptic jargon) and validate usability empirically against guidelines (`clig.dev`, WCAG) and community feedback.
- **Anti-Substitution Fidelity Gate:** Never mark `DONE` when a placeholder, mocked service, trimmed dataset, or synthetic fixture replaced the requested deliverable; mark `PARTIAL` until the operator signs off.
- **Zero-Silent-Block Gate:** completion stays blocked while any requirement row, `TODO.md` entry, or handoff line carries `Blocked`, `PARTIAL`, `STUB`, or `DEFERRED`; surface each marker in the handoff instead of hiding it.
- **Atomic Commits & Composite Verify:** One concern per commit (`<= 72` chars, code + tests together), gated on `node scripts/agent/overwatch.mjs verify --repo .` and `node scripts/agent/overwatch.mjs audit --repo .` exiting `0`.

## Dedicated T3 Cron Supervisor (Never Hijack the Orchestrator Thread)

- **One cron owner per project:** `schedule_task` runs on its own long-lived **Dedicated T3 Cron Supervisor** thread, launched once with an explicit `modelSelection` from `orchestrator_capabilities`. It schedules and nudges; it never owns repository work.
- **Never bind a schedule to the orchestrator:** never call `schedule_task` with `bindToCurrentThread: true` + `freshSession: true` from the Main Orchestrator thread. That injects a blank provider session into the thread that holds the live plan (Thread Hijack), parks real work behind a fresh-context wakeup (Idle Trap), and keeps firing at a settled thread after rotation (Orphaned Schedule).
- **Discover, do not bind:** each cron run calls `t3_thread_list` with `projectId`, reads `Active Sessions & Harness Topology` from `_handoff/HANDOFF.md`, resolves the live orchestrator, then performs exactly one bounded action (`t3_thread_read` for status or one `t3_thread_send` wakeup) and stops. Never guess a thread id; keep live ids in untracked `_handoff/`/`.cache/` state.
- **Rotation-safe:** record the cron thread id in `_handoff/HANDOFF.md` so a rotated orchestrator is rediscovered on the next tick. When the cron thread itself rotates, `delete_scheduled_task` the old task and create the replacement on the successor cron thread. Default Dedicated T3 Cron cadence is `20` minutes (`everyMs: 1200000`, distinct from Web's 1-hour recurring floor; interval minimum is `60000` ms); webhook payloads are untrusted input.
- **Skill-anchored prompts:** generate the Web supervision prompt with `overwatch.mjs prompt --kind web-schedule` and the cron prompt with `--kind cron-supervisor`; a hand-written, hyper-focused wave prompt that drops the standing skills is a defect.

## Hard Mechanical Self-Rotation & Explicit Model Selection Gate

- **Mechanical cutoffs (whichever hits first):** `>= 150` minutes (2.5 h), `>= 800` context items, `>= 30` supervisor runs, or `~200K` active tokens. At any breach: stop dispatch, commit cleanly with all gates green, write a `<= 40`-line `_handoff/HANDOFF.md`, `t3_thread_launch` the successor with an explicit `modelSelection` and a message pointing at the handoff, settle the predecessor (`t3_thread_organize`/`archive`), and record the successor id. Never rotate over uncommitted work and never wait for auto-compaction.
- **Explicit `modelSelection` on every launch:** `delegate_task`, `t3_thread_launch`, and `schedule_task` always receive an explicit `modelSelection` resolved from `orchestrator_capabilities`. Omitting it lets a bulk worker silently inherit the orchestrator's high-tier model; if the catalog lacks the entry, stop and report "catalog unavailable" instead of inventing a provider/model.
- **Tiered fleet (Split-by-Audit-Type verifier routing):** high-reasoning tier for the orchestrator and all visual/UI audits, doc-alignment/Diataxis audits, and milestone/release code audits; bulk tier for implementers and mechanical per-slice build/test verifiers (escalating Round-2+ math/CUDA/geometry/concurrency bugs to the high-reasoning tier); cheapest verified tier for read-only scouts.
- **Accounting:** `overwatch.mjs session-record` merges session telemetry into `.cache/overwatch-session.json` and `wakeup --json` reports `sessionHealth.rotationDue` with the fired reasons for the mechanical age/items/runs cutoffs; `~200K` active token pressure is monitored via harness context usage before forced compaction, and a `rotationDue: true` result blocks new dispatch until the successor is live.

## File-Backed Briefs, Payload Caps & Sticky Compaction Recovery (v1.3.3)

- **Briefs live on disk:** stage detailed worker/verifier specs in gitignored `.cache/briefs/<lane>.md`; the launch carries only a `<= 500`-char `/goal` pointer. Generate with `overwatch.mjs prompt --kind <role> --brief-out .cache/briefs/<lane>.md` (writes the full brief and prints the pointer; optionally pass `--pointer`, which requires `--brief-out`) instead of pasting long instructions.
- **Strict payload caps:** keep every `delegate_task`, `t3_thread_launch`, `t3_thread_send`, and `schedule_task` message `< 1,500` chars, every `/goal` objective `< 4,000` chars (a strict harness rejects longer objectives at `itemCount: 4`), and emit at most `1-2` T3 MCP calls per planner step.
- **Verified failure modes:** a lazy `call_mcp_tool` bridge on harness release `>= 1.5.26` fails mid-stream with `400 INVALID_ARGUMENT` on `5,000-11,000`-char args (~`2%`, `0/1,089` under `5,000` chars) and turns ~`6%` sticky after auto-compaction on batched `t3-code` calls (`0/745` never-compacted; upstream `pingdotgg/t3code#51506` and `#53720`).
- **Sticky post-compaction recovery:** rotate before auto-compaction and never bare-retry a failed batched `400` turn - advance with exactly `1` single non-batched call or rotate cleanly, recording the incident in `_handoff/HANDOFF.md`.

## Parallel Worktree Floor, 25-Minute Stall Watchdog & Adversarial Verifier Stack

- **Parallel floor & immediate worktree pruning:** multi-file waves fan out `2-4` disjoint isolated worktrees (`workspaceStrategy: { type: "worktree" }`, `<= 1` writer per worktree), each with its own branch, explicit `modelSelection`, and self-contained brief. Commit before launching because T3 does not copy uncommitted edits, and run `git worktree remove` + `git worktree prune` right after each verified merge.
- **30-45m contract-first slices & Round-2 escalation:** cap bulk-worker slices to `30-45` min with explicit contracts/invariants and targeted inner tests (`1` full suite pre-commit). Escalate Round-2+ math, CUDA, geometry, or concurrency verification failures directly to the high-reasoning tier.
- **No blind polling + `25 min` stall watchdog:** use `notifyOnCompletion` for reactive completion wakeups (no fixed sleep loops). Every thread or subagent lane carries a `25`-minute heartbeat: at `25` minutes with no new commit, message, or log line, inspect it with `t3_thread_read`, steer once with a narrower instruction, and relaunch from its last clean commit if the next `25` minutes are also silent. Never wedge a wave on a silent lane and never let one run `90` minutes unnoticed.
- **Independent adversarial verifier stack (Split-by-Audit-Type routing):** every worker merge is gated by a separate read-only verifier (`edit: deny`) that did not write the change. Mechanical per-slice build/test verifiers stay on the bulk tier (escalating Round-2+ math/CUDA/geometry/concurrency bugs to the high-reasoning tier); **all visual/UI audits, doc-alignment/Diataxis audits, and milestone/release code audits** MUST run on an independent Read-Only high-reasoning tier auditor. It re-runs the gates, inspects `git diff` for vacuous tests, and returns `PASS`/`BLOCK` with `file:line` evidence.
- **Hourly live research on the hardest blocker:** while the top blocker is `>= 90` minutes old (`researchStale`), each wakeup spends one bounded research action (web/primary docs/papers/forums/Context7) and records the cited finding before resuming implementation.
<!-- overwatch:managed:end -->

<!-- Project-owned rules below this line are preserved untouched by `overwatch upgrade`. -->
## Project-Specific Rules

- Add repository build/test commands, domain conventions, and project-specific guardrails here.
