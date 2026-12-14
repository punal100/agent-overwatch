<!-- overwatch:managed:start version="1.3.5" -->
# Repository Instructions for Coding Agents

Standing instructions for local coding agents (default cockpit: **T3 Code** in MCP mode, with optional multi-harness adapters for OpenCode, Antigravity, Claude Code, Codex CLI, Kilo, Cursor, etc.). Keep this managed block intact — `overwatch upgrade` updates only the delimited block and leaves all project-owned sections outside the markers untouched.

## Every Session, in Order

1. Read `docs/reference/requirements/operator-words.md` **first** (Rank-1 authority: verbatim human operator directives outrank code, comments, and older docs).
2. Read `docs/progress/GOAL.md`, `docs/progress/TODO.md`, and `_handoff/HANDOFF.md` (if rotating in from a previous session).
3. On the default **T3 Code** cockpit (`cockpit: "t3"`, `t3.mode: "mcp"`), use native T3 threads, worktrees, messaging, and `schedule_task` — do not arm a blocking inbox polling loop. On non-T3 harnesses that opt into `_handoff/inbox/`, keep **one** singular reactive watcher armed via `node scripts/agent/inbox-watchdog.mjs --wait` (PID-locked, zero idle token burn) and archive finished packets to `_handoff/archive/<id>/` with `RESULT.md` **only** after all verification commands exit `0`.
4. **Script-first context discipline:** Never dump whole large files into context:
   - `node scripts/agent/overwatch.mjs <verify|audit|wakeup|doctor|prompt|session-record|t3|sync|oc|ag>` — composite verification (`audit-guard`, `privacy-scan`, `doctor`, `agentScripts.test.mjs`, and `verifyHooks`), multi-stage adversarial audit (`privacy`, `hardcodes`, `diataxis`, `invariants`), status sweep, environment checks, canonical prompt generation/session telemetry, and delegated T3/Drive/legacy tools
   - `node scripts/agent/overwatch.mjs prompt --kind <web-schedule|web-instructions|web-handoff|cron-supervisor|orchestrator-goal|worker-slice|adversarial-verifier> [--repo .] [--json]` — emits the canonical, skill-anchored prompt for that role (`web-schedule` and `cron-supervisor` are the supervised-schedule pair; `web-instructions` is the vendor-neutral 3-rule custom instructions block; `web-handoff` is the mode-neutral manual Web session handoff prompt)
   - `node scripts/agent/overwatch.mjs session-record [--repo .]` — merges session telemetry (`started-at`/`ageMin`, `itemCount`, `runCount`, workers, research/rotation timestamps, cron role) into repo-local gitignored `.cache/overwatch-session.json`; `wakeup` `sessionHealth` evaluates the mechanical `age` (`>= 150m`), `items` (`>= 800`), and `runs` (`>= 30`) cutoffs (`rotationDue` with `rotationReasons[]`), while `~200K` active token pressure is monitored via harness context usage before forced compaction
   - `node scripts/agent/query-reqs.mjs <topic>` — ranked requirement & operator-quote search
   - `node scripts/agent/code-outline.mjs <file | --tokens-check>` — exact `start..end` symbol line ranges before bounded reads
   - `node scripts/agent/record-prompt.mjs --kind <operator|goal>` — record verbatim prompts (`15 KiB` active cap with auto-archiving)
   - `node scripts/agent/audit-guard.mjs [--staged] [--strict-diff]` — doc links, `15 KiB` cap, tracked-tree privacy/leak/encoding check, forbidden harness terms, AI-packet pollution, and diff hygiene
   - `node scripts/agent/privacy-scan.mjs [--json]` — tracked-tree privacy scan honoring declarative `privacyAllow` rules while enforcing zero tolerance on real identities, hostnames, `*.t3.codes` URLs, secrets, and private router slugs
   - `node scripts/agent/t3-ctl.mjs <status|threads|launch|send|wait|read|interrupt|worktrees|env> --repo <path>` — host-local T3 Code cockpit control with project/model/dirty-tree guards, `--plan` validation, and shared launch leases (`overwatch t3` delegates)
   - `node scripts/agent/swarm-plan.mjs --repo <path> --tasks <n> --phase <active|feature-complete|turn-end> --pressure <none|elevated|severe> --provider <id> --model <slug>` — dry-run opt-in swarm roster with demand-driven lanes, worktree `workspaceStrategy`, read-only scouts, and a verifier gate; never launches
   - `node scripts/agent/drive-code-sync.mjs --repo <path> --remote <name:subdir>` — git-whitelist one-way Drive sync (secrets filtered, anti-wipe guards, machine-wide lock)
   - Optional non-T3 helpers (only when opted in): `node scripts/agent/opencode-ctl.mjs <active|spawn|steer|interrupt|approve-safe|dedup|context> --repo <path> [--transport <auto|http|cli>]` and `node scripts/agent/inbox-watchdog.mjs <--check|--wait|--draft|--send|--recall|--stage|--write-handoff>`
5. Protect the OS drive: keep system-drive free space `>= 25 GiB`, redirect heavy `TEMP`/`TMP`/build caches to gitignored scratch directories on the project data drive, and never delete OS-drive files without operator permission.

## Operator Words & Atomic Requirements Commit Gate (Priority #0)

- Every genuine human operator prompt introducing requirements, constraints, preferences, corrections, scope changes, or refinements MUST be recorded verbatim into `docs/reference/requirements/operator-words.md` via `node scripts/agent/record-prompt.mjs`, and committed atomically as `docs(requirements): record P<NN> verbatim operator directive` BEFORE any code edit (or as the turn/milestone's first commit) - never skipped, paraphrased, or left uncommitted.
- **Capture initial AND in-between words:** Record the first operator prompt AND every substantive in-between follow-up, correction, `/btw` note, and refinement - not just the opening message. When the active file nears its `15 KiB` cap, move older completed/superseded entries **verbatim** into the `operator-words-archive/` shards (or `operator-words-archive.md` shards); never trim, summarize, or delete operator wording to make room.
- Keep `operator-words.md` strictly human-only (`15 KiB`): never AI `/goal` walls or supervisor packets. Verify commit freshness on scheduled wakeups and pre-rotation audits. If the file is missing in a target repository, stop and scaffold it before any work - never proceed without Rank-1 capture.
- **Zero magic numbers:** No magic number enters code or tests unless justified by documented physical/geometric invariants, calibration, or a named specification setting.

## Minimal Remote MCP & Harness-First Offload

- **Remote MCP (your self-hosted bridge) only minimal essentials:** orientation, read-only telemetry, dispatching/steering/rotating sessions, quick `1-2` image spot-checks, and human-blocker triage.
- **Offload ALL heavy lifting to the local coding harness:** deep codebase reading, multi-file edits, builds, test loops, planning, external research verification, auditing, cross-checking, and Drive live `code/` sync execution never run over the Web AI bridge.

## Main Coordinator Session & Per-Session Subagent Swarms

- **One authoritative `Main Coordinator Session` per project**, rotated at the mechanical cutoffs below (`>= 150` minutes, `>= 800` items, `>= 30` runs, or `~200K` tokens - whichever hits first) via `_handoff/HANDOFF.md`.
- It tracks companion/worker sessions, records active sessions/roles/harnesses/worktrees in `_handoff/HANDOFF.md` under `Active Sessions & Harness Topology`, owns integration/merge order, and hands off the full topology to its successor.
- **Session-level control never replaces a per-session subagent swarm:** each session still runs its own `2-4` parallel read-only explorer/verifier subagents plus `<= 1` scoped writer per worktree.

## Dedicated T3 Cron Supervisor (Never Hijack the Orchestrator Thread)

- **One cron owner per project:** `schedule_task` runs on its own long-lived **Dedicated T3 Cron Supervisor** thread at the **20-minute (`everyMs: 1200000`) default** (distinct from Gemini Web's 1-hour recurring floor; `60000` ms minimum). It is launched once with an explicit `modelSelection` (durable supervisor tier) and never owns repository work.
- **Never bind a schedule to the orchestrator:** never call `schedule_task` with `bindToCurrentThread: true` + `freshSession: true` from the `Main Coordinator Session`. That deploys a blank provider session onto the live working thread (Thread Hijack), parks the real work behind a fresh-context wakeup (Idle Trap), and leaves the schedule pointing at a settled thread after rotation (Orphaned Schedule).
- **Discover, do not bind:** every cron run resolves the live orchestrator by calling `t3_thread_list` with `projectId` and reading `Active Sessions & Harness Topology` in `_handoff/HANDOFF.md`. It performs exactly one bounded action - `t3_thread_read` for status or one `t3_thread_send` wakeup - then stops. It never guesses a thread id and never reads a private id from a tracked file.
- **Rotation-safe by construction:** record the cron thread id in `_handoff/HANDOFF.md`. When the orchestrator rotates, the cron discovers the successor on its next run instead of dying. When the cron thread itself rotates, `delete_scheduled_task` the old task and create the new one on the successor cron thread.
- **Skill-anchored wakeup text:** generate the cron prompt with `overwatch.mjs prompt --kind cron-supervisor` and the Web supervision prompt with `overwatch.mjs prompt --kind web-schedule`; never hand-edit a hyper-focused wave prompt that drops standing skills.

## Hard Mechanical Self-Rotation & Explicit Model Selection Gate

- **Mechanical cutoffs (whichever hits first):** `>= 150` minutes (2.5 h) wall clock, `>= 800` context items, `>= 30` supervisor runs, or `~200K` active tokens. Any breach is a hard stop: finish the current atomic write, commit cleanly (all gates green), write a `<= 40`-line `_handoff/HANDOFF.md`, launch the successor with `t3_thread_launch` using an explicit `modelSelection`, settle the old thread (`t3_thread_organize`/`archive`), and record the successor id before dispatching new work. Never wait for auto-compaction, never rotate over uncommitted work, and never let "one more wave" cross a cutoff.
- **Explicit `modelSelection` everywhere:** every `delegate_task`, `t3_thread_launch`, and `schedule_task` receives an explicit `modelSelection` resolved from `orchestrator_capabilities`. Omitting it lets bulk workers silently inherit the orchestrator's high-tier model. If the live catalog lacks the entry, stop and report "catalog unavailable" - never invent a provider/model and never fall back to a hidden default.
- **Tier the fleet (Split-by-Audit-Type verifier routing):** high-reasoning tier for the orchestrator and for all visual/UI audits, doc-alignment/Diataxis audits, and milestone/release code audits; bulk tier for implementers and mechanical per-slice build/test verifiers (escalating Round-2+ math/CUDA/geometry/concurrency bugs to the high-reasoning tier); cheapest verified tier for read-only scouts - each passed explicitly per launch.
- **Accounting:** `overwatch.mjs session-record` merges the telemetry record into `.cache/overwatch-session.json` and `overwatch.mjs wakeup --json` reports `sessionHealth.rotationDue` with the reasons that fired for the mechanical age/items/runs cutoffs; `~200K` active token pressure is monitored via harness context usage before forced compaction. A `rotationDue: true` result blocks new dispatch until the rotation completes.

## File-Backed Briefs, Payload Caps & Sticky Compaction Recovery (v1.3.3)

- **Briefs live on disk:** stage every detailed worker/verifier spec in gitignored `.cache/briefs/<lane>.md` and pass only a `<= 500`-char `/goal` pointer. Generate with `overwatch.mjs prompt --kind <role> --brief-out .cache/briefs/<lane>.md` (writes the full brief and prints the pointer; optionally pass `--pointer`, which requires `--brief-out`); never paste a prompt wall into a launch.
- **Strict payload caps:** keep every `delegate_task`, `t3_thread_launch`, `t3_thread_send`, and `schedule_task` message `< 1,500` chars, every `/goal` objective `< 4,000` chars (OpenCode rejects longer objectives at `itemCount: 4`), and emit at most `1-2` T3 MCP calls per planner step.
- **Verified failure modes:** Antigravity `>= 1.5.26` lazy `call_mcp_tool` fails mid-stream with `400 INVALID_ARGUMENT` on args around `5,000-11,000` chars (~`2%`, versus `0/1,089` failures under `5,000` chars) and becomes ~`6%` sticky after auto-compaction on batched `t3-code` calls (`0/745` on never-compacted threads; upstream `pingdotgg/t3code#51506` and `#53720`).
- **Sticky post-compaction recovery:** rotate proactively before auto-compaction. Never bare-retry a failed batched `400` turn - advance state with exactly `1` single non-batched call (for example one `t3_thread_read`) or rotate cleanly into a fresh session, and record the incident in `_handoff/HANDOFF.md`.

## Thin-Coordinator Subagent Delegation & Session Rotation

- **Main session = Thin Coordinator:** Never perform bulk multi-file reads (`> 2` files), large edits, or noisy build/test debug loops directly in the main context window.
  - **Scout / Research subagents** (`2–4` in parallel, read-only): map symbols and verify primary docs/forums (1-strike anti-guessing gate: research upstream docs whenever an attempt fails once).
  - **Implementer subagent** (**strictly `1` writer at a time** per working tree unless isolated in separate `git worktree` directories): implements one single-concern slice with tests and returns `<= 15` bullets.
  - **Dual-harness pairing & operator override:** OpenCode is not only a writer but also a planning, external research verification, adversarial auditing, and cross-checking partner - even when Antigravity is the primary writer. Enforce single-writer safety on any shared working tree with read-only companion lanes or isolated `git worktree` checkouts. Default asymmetry: Antigravity primary -> almost always pair OpenCode alongside planning/research/auditing/cross-checking/isolated-worktree work; OpenCode primary -> pair Antigravity selectively or rarely when its distinct strengths add value. The operator may override to `single-harness` or `dual-harness` at any time.
  - **Verifier subagent** (adversarial read-only, no file edits): independently checks `git diff`, requirement rows, and test outputs before marking a step `review` or `done`.
- **Rotation procedure:** at any mechanical cutoff (or after `2` failed strikes / rule drift) stop at a clean atomic commit boundary, write the `<= 40`-line `_handoff/HANDOFF.md`, launch the successor with an explicit `modelSelection`, and settle the predecessor. On Antigravity Desktop, always rotate via `.agents/antigravity-self-rotate.ps1` (or `.sh`) using `[/goal](slashCommand;goal) <Instructions>` wire syntax — never raw `CreateConversation` calls with plain `/goal`.

## Parallel Worktree Floor, 25-Minute Stall Watchdog & Independent Adversarial Verifiers

- **Parallel floor on multi-file waves:** fan out `2-4` disjoint isolated `git worktree` lanes (`<= 1` writer per worktree), each on its own branch with an explicit `modelSelection` and a self-contained brief. A serial single-lane sweep is acceptable only for a one-file or one-test slice.
- **`25 min` stall watchdog:** every subagent or thread lane carries a `25`-minute heartbeat. At `25` minutes with no new commit, log line, or message, inspect it (`t3_thread_read` or subagent status), steer once with a narrower instruction, and relaunch from its last clean commit if the following `25` minutes are also silent. Never wedge a wave on a silent lane and never let one run `90` minutes unnoticed.
- **Independent adversarial verifier stack (Split-by-Audit-Type routing):** every worker merge passes a separate read-only Adversarial Verifier (`edit: deny`) that was not the implementer. Mechanical per-slice build/test verifiers stay on the bulk tier (escalating Round-2+ math/CUDA/geometry/concurrency bugs to the high-reasoning tier); **all visual/UI audits, doc-alignment/Diataxis audits, and milestone/release code audits** MUST run on an independent Read-Only high-reasoning tier auditor. The verifier re-runs the gates itself, inspects `git diff` for vacuous tests, and returns `PASS`/`BLOCK` with `file:line` evidence.
- **Hourly live research on the hardest blocker:** while a blocker is `>= 90` minutes old (`researchStale`), every wakeup spends one bounded research action on it (web/primary docs/papers/forums/Context7) and records the finding before resuming implementation. Stale research is a blocker, not a background task.

## External Research, Context7 & Verification Protocol

- **Training data = hypothesis (6–18 months stale):** Never claim APIs, flags, or capabilities exist (or are impossible) from memory when a lookup can verify them.
- **Mandatory triggers:** Research before coding unverified third-party APIs, SDKs, versions, CLI flags, or compiler/driver/hardware behaviors; on a **1–2 strike anti-guessing gate** (after 1–2 failed attempts on the same error or metric flatline, stop trial-and-error and look up the exact error against the installed version); and before architectural or dependency choices (verify legitimacy before hand-rolling).
- **Lookup order & subagent fallback:** Prefer Context7 MCP (`resolve-library-id` -> `query-docs`, replacing legacy `get-library-docs`). Because spawned subagents may not inherit project-scoped MCP servers, fall back to installed `ctx7` CLI (`ctx7 library <name> <query>` -> `ctx7 docs <libraryId> <query> [--language ...] [--json]`) — **never** use `npx --yes` to silently auto-download packages. Include the exact installed version (`package.json`, `go.mod`, `CMakeLists.txt`, `Cargo.toml`, `pyproject.toml`) and current year in web queries; read primary pages and check publication dates.
- **Source hierarchy & confidence tags:**
  - **Tier 1 (`HIGH`):** Context7, local installed source/headers/`--help`, and official vendor docs/release notes pinned to the installed version.
  - **Tier 2 (`MEDIUM`):** Official GitHub issues/PRs, technical papers, or benchmarks corroborated by a second source.
  - **Tier 3 (`LOW`):** Blogs, forums, or model memory — never ship blindly; mark `LOW` and verify via Tier 1 or an isolated reproduction.
- **4 pitfalls & no-search rule:** Guard against **Configuration Scope Blindness** (inspect global/project/local/workspace layers), **Deprecated Features** (check changelogs/dates), **Negative Claims Without Evidence** (verify impossibility via official docs), and **Single Source Reliance** (corroborate critical claims). If the active runtime lacks web/Context7 search, **never fabricate URLs, signatures, or findings** — emit a compact `RESEARCH_NEEDED` block with exact questions and target versions for the supervising orchestrator.
- **Context protection:** Run multi-source research inside read-only `explorer` subagents returning a compact brief (`Verified Answer`, `Target Version`, `Confidence: HIGH/MEDIUM/LOW`, `Sources`, `Pitfalls / Don't Hand-Roll`).

## Multi-Project Compute Policy, Skeptical Audits, Optimization, UI/UX & Diataxis
- **Always-On Skeptical Research & Dual-Plane Verification:** Treat model memory, worker claims, and single-source answers as unverified hypotheses. Cross-check claims against Context7, official primary docs, research papers, and developer forums/issues, tighten assumptions before editing, and run an independent read-only adversarial audit (`edit: deny`) before merge or release.
- **4-Stage Adversarial Audit (`overwatch.mjs audit --repo .`):** Run (1) bug/hygiene/privacy/manifest scan, (2) unnecessary hardcoded-value audit (`hardcodeAudit`, flagging raw local paths, loopback/ephemeral ports, raw timer/sleep literals, and unexplained magic thresholds outside named `UPPER_SNAKE_CASE` constants), (3) strict Diataxis documentation gate (`tutorials/`, `how-to/`, `reference/`, `explanation/` indexed in `docs/README.md`), and (4) deterministic property-based tests + formal invariant proofs/counterexamples.
- **3-Stage Performance & Hardware Utilization Protocol:** Never optimize blindly: (1) **Profile & locate bottlenecks** with measured baseline timings/profiles (`ms`, I/O, CPU/GPU utilization), (2) **Eliminate algorithmic, parallelization, redundant I/O, and GPU bottlenecks**, and (3) **Verify efficient max hardware utilization** with empirical before/after benchmarks and zero semantic or guardrail regression.
- **Forum- & Guideline-Backed UI/UX Usability Proof:** For any CLI or graphical surface, require first-time-user clarity (everyday commands/flows first, copy-paste examples), informative actionable errors (what happened + exact next command), zero cryptic jargon, empirical usability walkthroughs/visual checks, and cross-checking real user expectations against UX guidelines (e.g., `clig.dev`, WCAG) and community feedback.
- **Compute fence:** When two repositories share one workstation's GPU/CPU/disk, declare the exclusive resource and owning project for the current wave in `_handoff/HANDOFF.md`; pause the other project's heavy work and never let two harnesses saturate the same accelerator. See `docs/explanation/multi-project-compute-policy.md`.
- **Anti-Substitution Fidelity Gate:** Never mark `DONE` when a lower-fidelity proxy (procedural render, placeholder asset, mocked service, trimmed dataset, or synthetic fixture) replaced the requested artifact. Mark `PARTIAL`, name the exact substitution, and keep completion blocked until the operator signs off.
- **Zero-Silent-Block Gate:** completion is blocked while any requirement row, `TODO.md` entry, or handoff line still carries `Blocked`, `PARTIAL`, `STUB`, or `DEFERRED`. Surface every marker in the wakeup report and the handoff; never present a blocked milestone as `DONE`, and never delete a marker to clear the gate.

## Atomic Commits

- One concern per commit (`<REQ-ID> <imperative>`, `<= 72` chars, present tense, code + test together, `overwatch.mjs verify` + `overwatch.mjs audit` green). Never report an unrun check as passing.
<!-- overwatch:managed:end -->

<!-- Project-owned rules below this line are preserved untouched by `overwatch upgrade`. -->
## Project-Specific Rules

- Add repository build/test commands, domain conventions, and project-specific guardrails here.
