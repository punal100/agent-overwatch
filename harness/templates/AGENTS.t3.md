<!-- overwatch:managed:start version="1.3.2" -->
# Repository Instructions for Coding Agents (T3 Code Cockpit)

Standing governance instructions managed by Agent Overwatch for a **T3 Code** cockpit (`cockpit: "t3"`, `t3.mode: "mcp"`). `overwatch upgrade` atomically replaces only this delimited block and leaves 100% of project-owned sections outside the markers untouched.

## Every Session, in Order

1. Read `docs/reference/requirements/operator-words.md` **first** (Rank-1 authority: verbatim human operator directives outrank code, comments, and older docs).
2. Read `docs/progress/GOAL.md`, `docs/progress/TODO.md`, and `_handoff/HANDOFF.md` (if rotating in from a previous session).
3. Use native T3 Code threads, isolated git worktrees, `t3_thread_send`/`t3_thread_read`, `schedule_task`, and `watch_pull_request`. Keep one writer per worktree, parallel read-only scouts for multi-file exploration, and a read-only verifier (`edit: deny`) before declaring any slice done.
4. **Script-first context discipline:** Never dump whole large files into context:
   - `node scripts/agent/overwatch.mjs verify --repo .` — composite verification gate (`audit-guard`, `privacy-scan`, `doctor`, `agentScripts.test.mjs`, and configured `verifyHooks`)
   - `node scripts/agent/overwatch.mjs audit --repo .` — multi-stage adversarial audit (bug/hygiene/privacy, unnecessary hardcoded values, strict Diataxis docs, formal invariants)
   - `node scripts/agent/overwatch.mjs wakeup --repo . --json` — deterministic status sweep (T3 MCP mode, git/worktrees, disk headroom, audit summary, Drive lock/index)
   - `node scripts/agent/overwatch.mjs doctor --repo .` — environment, manifest, managed-block, and governance checks
   - `node scripts/agent/query-reqs.mjs <topic>` — ranked requirement & operator-quote search
   - `node scripts/agent/code-outline.mjs <file | --tokens-check>` — exact `start..end` symbol line ranges before bounded reads
   - `node scripts/agent/record-prompt.mjs --kind <operator|goal>` — verbatim operator directive & numbered `/goal` recorder (`15 KiB` active cap with hysteresis archiving)
   - `node scripts/agent/audit-guard.mjs [--staged] [--strict-diff]` — doc links, `15 KiB` cap, privacy/leak/encoding checks, `forbiddenHarnessTerms`, AI-packet guard, and diff hygiene
   - `node scripts/agent/privacy-scan.mjs [--json]` — tracked-tree privacy scanner honoring declarative `privacyAllow` rules while staying zero-tolerance on real usernames, hostnames, `*.t3.codes` URLs, secrets, and private router slugs
   - `node scripts/agent/t3-ctl.mjs <status|threads|launch|send|wait|read|interrupt|worktrees|env> --repo .` — host-local T3 CLI fallback with project/model/dirty-tree guards and `--plan` dry run
   - `node scripts/agent/swarm-plan.mjs --repo . --tasks <n> --phase <active|feature-complete|turn-end> --pressure <none|elevated|severe> --provider <id> --model <slug>` — deterministic dry-run swarm planner
   - `node scripts/agent/drive-code-sync.mjs --repo . --remote <name:subdir>` — git-whitelist one-way Drive sync (only when Drive sync is used)
5. Protect the OS drive: keep system-drive free space `>= 25 GiB`, redirect heavy caches to gitignored scratch directories, and never delete OS-drive files without operator permission.

## Operator Words & Atomic Requirements Commit Gate (Priority #0)

- Record every genuine human directive (initial prompt AND substantive in-between follow-ups, corrections, `/btw` notes, and refinements) verbatim via `node scripts/agent/record-prompt.mjs --kind operator` into `docs/reference/requirements/operator-words.md`, and commit atomically as `docs(requirements): record P<NN> verbatim operator directive` before any code edit (or as the turn/milestone's first commit).
- Keep `operator-words.md` strictly human-only and under `15 KiB`; move completed/superseded entries verbatim into `operator-words-archive/` shards rather than trimming or summarizing.
- If `docs/reference/requirements/operator-words.md` is missing, stop and scaffold it before any work — never proceed without Rank-1 capture.
- **Zero magic numbers:** No magic number enters code or tests unless justified by documented invariants, calibration, or a named specification setting.

## Per-Session `/goal`, Subagent Isolation & Verification

- Open every dispatched or rotated thread with a scoped `/goal` (Objective, Target Worktree/Files, Hard Constraints, Evidence-Backed Completion Conditions).
- **Thin-Coordinator execution:** Delegate multi-file exploration (`> 2` files) to `2-4` parallel read-only scouts, keep `<= 1` scoped implementer per worktree, and run an independent read-only verifier (`edit: deny`) before marking work done.
- **Always-On Skeptical Research & Verification:** Treat training data and worker summaries as hypotheses; cross-check APIs, flags, research papers, and developer forums/issues against Context7 (`resolve-library-id` -> `query-docs`, or installed `ctx7` CLI — never `npx --yes`) and official docs (`HIGH` / `MEDIUM` / `LOW` confidence; emit `RESEARCH_NEEDED` if offline), and run an independent read-only adversarial audit (`edit: deny`) before merge or release.
- **4-Stage Adversarial Audit:** Before landing changes, verify (1) bug/hygiene/privacy/manifest integrity, (2) zero unnecessary hardcoded values (`hardcodeAudit`), (3) strict Diataxis documentation structure (`tutorials/`, `how-to/`, `reference/`, `explanation/` indexed in `docs/README.md`), and (4) deterministic property-based tests & formal invariants.
- **3-Stage Performance & Hardware Utilization:** (1) Profile & locate real bottlenecks with baseline timings, (2) eliminate algorithmic, parallelization, I/O, and GPU bottlenecks, and (3) verify efficient hardware utilization with measured before/after benchmarks and zero regression.
- **Forum- & Guideline-Backed UI/UX Usability Proof:** Keep CLIs and interfaces clear for first-time users (everyday commands first, copy-paste examples, actionable errors stating what happened and the exact next command, zero cryptic jargon) and validate usability empirically against guidelines (`clig.dev`, WCAG) and community feedback.
- **Anti-Substitution Fidelity Gate:** Never mark `DONE` when a placeholder, mocked service, trimmed dataset, or synthetic fixture replaced the requested deliverable; mark `PARTIAL` until the operator signs off.
- **Atomic Commits & Composite Verify:** One concern per commit (`<= 72` chars, code + tests together), gated on `node scripts/agent/overwatch.mjs verify --repo .` and `node scripts/agent/overwatch.mjs audit --repo .` exiting `0`.
<!-- overwatch:managed:end -->

<!-- Project-owned rules below this line are preserved untouched by `overwatch upgrade`. -->
## Project-Specific Rules

- Add repository build/test commands, domain conventions, and project-specific guardrails here.
