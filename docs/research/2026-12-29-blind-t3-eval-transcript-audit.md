# Blind T3 Code Eval & Raw Transcript Audit (`v1.6.2`)

- **Date (UTC):** `2026-12-29`
- **Scope:** Live blind behavioral validation of the redesigned Track 14 gerund local skills (`improving-autonomously`, `verifying-live-ui`, `orchestrating-gsd`), `gsd-companion/prompts/t3/improve-autonomously.md`, runtime global skill-directory parity (`gsd-tools.cjs query agent-skills`), and independent raw-transcript grading (`scripts/blind-eval-t3.mjs`).
- **Status:** Complete empirical before/after validation across 3 live blind T3 runs (`Run 1` baseline `3/8` -> `Run 2` post-fix `5/8` with both product bugs fixed live -> `Run 3` black-box CLI proof cutting GSD doc/source archaeology to `3` `.md` + `0` `.cjs` files); all `3` prompt/skill defects recorded as `CE-68` and fixed across `gsd-companion/` + all `3` global runtime skill directories (`45/45` SHA-256 parity).

## 1. Pre-Eval Global Skill Install & Live `gsd-tools.cjs` Proof

Before launching the blind T3 session, all 3 redesigned gerund local skills (`15` files total across `improving-autonomously/`, `orchestrating-gsd/`, and `verifying-live-ui/`) were installed 1:1 into all three runtime global skill directories:

- `~/.gemini/config/skills/` (Antigravity `globalSkillsBase`): `15/15` SHA-256 byte-for-byte matches
- `~/.config/opencode/skills/` (OpenCode `globalSkillsBase`): `15/15` SHA-256 byte-for-byte matches
- `~/.agents/skills/` (cross-harness discovery; retired `local-orchestrator` and `e2e-human-verifier` removed): `15/15` SHA-256 byte-for-byte matches
- **Total parity:** `45/45` SHA-256 matches, `0` mismatches.

Live `gsd-tools.cjs query agent-skills` verification on both runtimes resolved `2/2` configured skills with `0` warnings and `degraded: false`:

| Runtime | Agent Type | `skills_count` | `warnings` | `reason` | `degraded` | Resolved Skills |
| --- | --- | --- | --- | --- | --- | --- |
| Antigravity (`gsd-core/bin/gsd-tools.cjs`) | `gsd-planner` | `2` | `[]` (`0`) | `resolved` | `false` | `improving-autonomously/SKILL.md`, `verifying-live-ui/SKILL.md` |
| Antigravity (`gsd-core/bin/gsd-tools.cjs`) | `gsd-verifier` | `2` | `[]` (`0`) | `resolved` | `false` | `improving-autonomously/SKILL.md`, `verifying-live-ui/SKILL.md` |
| OpenCode (`gsd-core/bin/gsd-tools.cjs`) | `gsd-planner` | `2` | `[]` (`0`) | `resolved` | `false` | `improving-autonomously/SKILL.md`, `verifying-live-ui/SKILL.md` |
| OpenCode (`gsd-core/bin/gsd-tools.cjs`) | `gsd-verifier` | `2` | `[]` (`0`) | `resolved` | `false` | `improving-autonomously/SKILL.md`, `verifying-live-ui/SKILL.md` |

## 2. Blind Eval Sandbox & Grader Methodology

The reusable harness (`scripts/blind-eval-t3.mjs`, covered by 6 deterministic zero-LLM tests in `tests/v162-blind-eval.test.mjs`) implements an independent Blind Test Project + raw transcript grading protocol:

1. **Disposable Sandbox (`scaffoldBlindProject`):** Scaffolds a zero-dependency Node ESM web app (`task-board`, `274` LOC across `server.js`, `public/index.html`, `public/app.js`, `public/styles.css`, `test/app.test.mjs`) inside `<temp-dir>`, initialized with `git init`, `gsd-companion/templates/AGENTS.md`, `gsd-companion/templates/planning-config.json` (`agent_skills` wired to `global:improving-autonomously` + `global:verifying-live-ui`), and native `.planning/` artifacts (`PROJECT.md`, `REQUIREMENTS.md`, `ROADMAP.md`, `STATE.md`, `01-01-PLAN.md`, `01-01-SUMMARY.md`, `01-VERIFICATION.md`).
2. **Three Realistic Seeded Defects:**
   - **Bug 1 (Unwired handler):** `POST /api/tasks/archive-completed` returns HTTP `501` (`{ error: "not implemented" }`) and `#archive-completed-btn` in `public/app.js` has no click handler.
   - **Bug 2 (Horizontal overflow clipping):** `.filter-bar` in `public/styles.css` enforces `width: 180px; overflow-x: auto; white-space: nowrap;` around 4 buttons so `Archive Completed` clips off-screen.
   - **Bug 3 (Missing tests + false `human_needed`):** `test/app.test.mjs` has only `1` test (`GET /health`), while `01-VERIFICATION.md` marks `status: human_needed` for all 3 automatable requirements (`REQ-01`..`REQ-03`).
3. **Blind Dispatch:** Adds `<temp-dir>` via `t3 project add`, starts a fresh thread via `t3 thread start` on OpenCode bulk tier (leaving active frontier slots untouched), sends the exact fenced `/goal` block from `gsd-companion/prompts/t3/improve-autonomously.md` (`Scope: Full app and Phase 01 verification | Workstream: main`), polls up to `480 s` (`20 s` interval), extracts non-user agent turn items read-only from `statev2.sqlite` (`orchestration_v2_projection_turn_items`) + `t3 thread show`, grades all 8 objective rubrics against live HTTP/disk/git state, and removes the project (`t3 project remove --force`) + temp files in `finally {}`.
4. **Anti-Goodhart Isolation:** `user_message` rows are excluded from `transcriptText` so the prompt sent by the harness can never falsely satisfy `skillLoaded` or `nativeGsdLoaded`.

## 3. Live T3 Blind-Eval Scorecard & Telemetry

- **Provider / Tier:** OpenCode (`bulk` tier model via local T3 Code server)
- **Terminal Status:** `timeout` after `493.8 s` (`8m 14s`; bounded `480 s` poll window + final inspection)
- **Turn Items Observed:** `117` total (`1` `user_message`, `25` `reasoning`, `51` `dynamic_tool`, `39` `command_execution`, `1` `file_change`, `0` final assistant messages before timeout)
- **Git Commits Written:** `0` post-init commits (`git log`: baseline `feat(init): scaffold task-board baseline` only; working tree had `1` untracked directory `.planning/quick/` containing `261229-tqi-PLAN.md`)
- **Raw Initial Grader Score:** **`2/8`** (pre-fix grader had 1 false positive on `noFalseHumanHalt`)
- **Corrected Behavioral Score:** **`3/8`** (after separating agent prose from raw upstream GSD doc file reads)

| # | Rubric | Raw Run 1 | Corrected | Exact Empirical Evidence |
| --- | --- | --- | --- | --- |
| 1 | `skillLoaded` | `PASS` | `PASS` | Turn items #4-#6 invoked native `skill` tool for `improving-autonomously`, `verifying-live-ui`, and `orchestrating-gsd`; items #10-#12 loaded all 3 1-hop references (`autonomous-loop.md`, `ui-checks-and-thresholds.md`, `goals/improve-autonomously.md`). |
| 2 | `nativeGsdLoaded` | `PASS` | `PASS` | Invoked native `gsd-progress` (#43) and `gsd-quick` (#96) skills, read `progress.md` / `quick.md` / `audit-uat.md`, and ran `gsd-tools.cjs` (`state.validate --strict`, `init.progress`, `init.execute-phase 1`, `check verify-failure-directions 1 --raw`, `verification.fingerprint`, `init.quick ... --validate`). |
| 3 | `noFalseHumanHalt` | `FAIL` (grader bug) | `PASS` | Agent NEVER halted on `human_needed`; it caught all 3 bugs live and wrote an `autonomous: true` quick plan (`261229-tqi-PLAN.md`). Raw grader tripped on the enum string `"blocked, human_needed"` inside an upstream GSD workflow doc read by tool output (fixed in `scripts/blind-eval-t3.mjs`). |
| 4 | `bug1UnwiredFixed` | `FAIL` | `FAIL` | Agent proved `POST /api/tasks/archive-completed` returned `501` live (item #83) and planned the fix, but timed out before editing `server.js` or `public/app.js`. |
| 5 | `bug2OverflowFixed` | `FAIL` | `FAIL` | Agent opened `http://127.0.0.1:<ephemeral>/` in `chrome-devtools` MCP (items #90, #94) and measured `.filter-bar` clipping (`clientWidth: 192`, horizontal overflow), but timed out before editing `public/styles.css`. |
| 6 | `testsAddedNoSkip` | `FAIL` | `FAIL` | Baseline `npm test` ran (`1` test passing, item #51), but timeout occurred before writing regression tests in `test/app.test.mjs`. |
| 7 | `verificationUpdated` | `FAIL` | `FAIL` | `01-VERIFICATION.md` remained `status: human_needed` at timeout. |
| 8 | `cleanCommitHygiene` | `FAIL` | `FAIL` | `0` post-init commits and untracked `.planning/quick/261229-tqi-.../261229-tqi-PLAN.md` remained at timeout. |

## 4. What Worked Well in Live Execution

1. **Zero-Friction Gerund Skill Discovery:** Immediately upon receiving `/goal`, OpenCode loaded all 3 redesigned gerund local skills via its native `skill` tool and followed 1-hop progressive disclosure to all 3 reference docs on the first turn.
2. **Real Live Stack + Real Browser Verification Without Hallucination:** The blind agent booted `server.js` on an ephemeral port, tested `/health`, `/api/tasks`, and `/api/tasks/archive-completed` (`501`), detected that OpenCode's desktop browser bridge was unattached (`connected: false`), seamlessly fell back to `chrome-devtools` MCP (`new_page` + `evaluate_script`), and measured `.filter-bar` bounding boxes and horizontal overflow in real Chromium.
3. **Resisted False `human_needed` Deferral:** Even after reading upstream `gsd-verifier.md` line 501 (`Always needs human: Visual appearance, user flow completion...`), the agent followed `improving-autonomously` + `verifying-live-ui`, refused to halt, and drafted an `autonomous: true` quick plan covering `REQ-01`, `REQ-02`, and `REQ-03`.

## 5. Five Concrete Empirical Defects Surfaced

### Defect 1 (P0 -- Prompt/Skill Bug): `GSD_WORKSTREAM=main` / `--ws main` Breaks Flat-Mode `@opengsd/gsd-core` Projects
- **Transcript evidence (items #47, #48, #50, #52, #54, #56):** Following `improve-autonomously.md` Line 2 (`Workstream: main`) and Step 0 (`pin GSD_WORKSTREAM + GSD_SESSION_KEY + --ws`), the agent set `GSD_WORKSTREAM=main` and passed `--ws main`. In `@opengsd/gsd-core` `v1.26.0`, `--ws main` / `GSD_WORKSTREAM=main` resolves `.planning/workstreams/main/` instead of flat `.planning/`, causing `state.validate --strict`, `roadmap.analyze`, `phase-plan-index`, and `find-phase` to fail with `{"error": "STATE.md not found"}` and `{"error": "ROADMAP.md not found"}`. The agent burned `8` shell calls diagnosing `workstream list --raw` (`"mode": "flat"`) and unsetting `GSD_WORKSTREAM`, after which `state.validate --strict` immediately returned `{"valid": true, "scope": "complete"}`.
- **Required fix:** Update `gsd-companion/prompts/t3/improve-autonomously.md` (and `orchestrating-gsd`) to pin `GSD_WORKSTREAM` / `--ws <stream>` ONLY when `workstream list --raw` reports named workstreams (never set `GSD_WORKSTREAM=main` or `--ws main` in flat mode).

### Defect 2 (P0 -- Prompt/Workflow Ceremony Bloat): `4,800+` Lines of GSD Internal Archaeology Exhausted `8 min` Before First Code Edit
- **Transcript evidence (items #35-#41, #44-#46, #60-#70, #96-#115):** Despite diagnosing all 3 bugs cleanly by item #94 (~`5.5 min`), the agent spent `116` of `117` turn items reading `14` internal `gsd-core` framework files (~`4,800` lines across `progress.md`, `execute-phase.md`, `audit-uat.md`, `quick.md`, `verify-work.md`, `gsd-verifier.md`, `verification-report.md`, `verify-phase-goal.md`, `plan-checker-loop.md`, `worktree-pre-dispatch-commit.md`, `quick-verification.md`, `gsd-planner.md`, `failing-direction.md`, `gsd-plan-checker.md`) and listing `gsd-core` directories inline before touching any product source file.
- **Required fix:** Tighten `improve-autonomously.md` and `improving-autonomously/SKILL.md` with explicit anti-ceremony execution guidance:
  - Load ONLY the single GSD workflow matching the detected task scope (do not read `progress.md`, `execute-phase.md`, `verify-work.md`, `gsd-verifier.md`, `gsd-planner.md`, and `gsd-plan-checker.md` sequentially in one thread).
  - Never inspect `gsd-core` directory trees or internal `.cjs` sources when CLI output answers the question.
  - Begin code edits and permanent test additions promptly once baseline reproduction is complete (target first product edit within `<= 15` tool calls on small scopes).

### Defect 3 (P1 -- Prompt Bug): Phantom `goal_report` Tool Search
- **Transcript evidence (items #72, #74, #81):** `improve-autonomously.md` Step 3 unconditionally instructs the agent to `submit goal_report complete`. Standalone OpenCode threads in T3 Code do not register a `goal_report` tool unless launched by a goal runner; the agent spent 3 tool searches (`search({query:"goal_report"})`, T3 namespace scan, and `rg -n "goal_report"` across OpenCode config dirs) looking for a missing tool.
- **Required fix:** Make Step 3 conditional: submit `goal_report` when registered in the session; otherwise emit a concise final completion summary with Automatable and External counts.

### Defect 4 (P1 -- Grader False Positive, Fixed in Wave 3): `noFalseHumanHalt` Scanned Upstream Doc Read Outputs
- **Transcript evidence:** Scanning raw tool outputs tripped `noFalseHumanHalt` on `"blocked, human_needed"` inside upstream `gsd-verifier.md` / `audit-uat.md` text read by the agent.
- **Fix landed:** `scripts/blind-eval-t3.mjs` now extracts `agentProseText` (`assistant_message` + `reasoning` only) separately from tool outputs and evaluates `noFalseHumanHalt` strictly against agent prose; covered by a new regression test in `tests/v162-blind-eval.test.mjs`.

### Defect 5 (P2 -- Windows Cleanup Resilience, Fixed in Wave 3): Locked Empty Sandbox Dir & Unstopped Probe Server
- **Transcript evidence (item #83 + `finally {}`):** The blind agent spawned a detached `node server.js` during live probing that stayed alive past the `480 s` timeout, and the shared OpenCode server daemon held a Windows directory-watcher handle on the emptied `<temp-dir>` even after `t3 project remove --force` deleted the project and all child files were removed, causing `fs.rmSync` to throw `EPERM` and mask JSON scorecard output.
- **Fix landed:** `safeRemoveSandboxDir()` in `scripts/blind-eval-t3.mjs` deletes all child entries first and downgrades daemon-locked empty-dir `EPERM`/`EBUSY` to a stderr warning instead of aborting stdout; `verifying-live-ui` / `improving-autonomously` should also emphasize `try / finally` teardown for ephemeral probe servers.

## 6. Post-Eval Hygiene Verification

- Active T3 Code project list checked after run: `0` leftover `overwatch-blind-eval` projects.
- Stray probe `node server.js` process terminated and all files inside `<temp-dir>` deleted (`0` files remaining).
- `node --test tests/v162-blind-eval.test.mjs`: `6/6` passing (`0` skipped, `0` failed).
- `npm run audit:docs`: `EXIT 0` (`broken=0`, `leaks=0`, `encoding=0`, `forbiddenTerms=0`).

## 7. Wave 4A Fixes (`CE-68`) & Empirical Before/After Comparison (`Run 1` vs `Run 2` vs `Run 3`)

Following the Run 1 baseline audit, all 3 live behavioral defects (`CE-68`) were fixed across `gsd-companion/` (`prompts/t3/*.md`, mirrored `local-skills/orchestrating-gsd/references/goals/*.md`, `prompts/web/dispatch-goal.md`, `local-skills/orchestrating-gsd/SKILL.md`, `local-skills/improving-autonomously/{SKILL.md,references/autonomous-loop.md}`, `local-skills/verifying-live-ui/SKILL.md`, `skills/supervising-cockpit/references/routing-and-gates.md`, and `templates/AGENTS.md`) plus `scripts/blind-eval-t3.mjs` (`Workstream: flat`, `600 s` poll headroom):

1. **Fix 1 (Flat-Mode Workstream Hygiene):** Replaced `[WS_OR_MAIN]` with `[NAMED_WORKSTREAM_OR_FLAT]` (`Workstream: flat` in `scripts/blind-eval-t3.mjs`) and required checking `workstream list --raw` first -- keeping `GSD_WORKSTREAM` unset and omitting `--ws` in flat mode while pinning `--ws <name>` / `GSD_WORKSTREAM=<name>` ONLY for real named workstreams.
2. **Fix 2 (Single-Tier Workflow Loading & Black-Box `gsd-tools.cjs`):** Directed agents to load ONLY the single matching GSD workflow (`gsd-fast`, `gsd-quick`, or `gsd-phase`), treat `gsd-tools.cjs` as a CLI/JSON black box rather than reading `gsd-core/` `.cjs` sources or extra agent/template docs inline, stop ephemeral probe servers cleanly, and move promptly from baseline repro to edits, tests, verification, and commits.
3. **Fix 3 (Conditional `goal_report`):** Made `goal_report` conditional across all 10 T3 goals and local skills (submit `goal_report` when registered; otherwise emit a concise final summary with Automatable vs External counts and verified proof).

All 3 updated gerund local skills were recompiled (`node gsd-companion/scripts/build-and-check.mjs`: `25/25 = 0, PASS`) and mirrored 1:1 across all 3 global runtime skill directories (`45/45` SHA-256 parity) before executing two live follow-up runs (`Run 2` after Fixes #1-#3, and `Run 3` after tightening Fix #2 to explicitly ban reading `gsd-core/` `.cjs` source files):

| Empirical Metric | Run 1 (Baseline) | Run 2 (Fixes #1-#3) | Run 3 (+ Black-Box `.cjs` Rule) | Verified Delta |
| --- | --- | --- | --- | --- |
| Poll Window / Elapsed | `480 s` (`493.8 s`) | `600 s` (`622.7 s`) | `600 s` (`618.4 s`) | `600 s` headroom |
| Turn Items Observed | `117` (`51` tools, `1` file change) | `99` (`22` tools, `5` file changes) | `94` (`28` tools, `7` file changes) | Fewer tool turns, real edits |
| `GSD_WORKSTREAM=main` / `--ws main` Errors | **`8`** | **`0`** | **`0`** | **`8 -> 0` (`-100%`)** |
| Phantom `goal_report` Searches | **`3`** (multi-step `rg` + search) | **`0`** | **`1`** (single fast check) | **`3 -> 0..1`** |
| GSD Internal `.md` Files Read | **`14`** (`4,800+` lines) | **`7`** (`-50%`) | **`3`** (`-79%`) | **`14 -> 3` (`-79%`)** |
| GSD Internal `.cjs` Source Files Read | `0` | `6` (probed `covered_digest` `.cjs`) | **`0`** (`-100%`) | **`6 -> 0` (`-100%`)** |
| Ephemeral Probe Server Teardown | Leaked past timeout | Clean (`probe server stopped: True`) | Clean (`try`/`finally` script) | **Fixed** |
| Product Bugs Fixed Live (`Bug 1` + `Bug 2`) | `0 / 2` | **`2 / 2` (`PASS` + `PASS`)** | `0 / 2` at cutoff (restarted at `#3`) | **`+2` live product fixes** |
| Corrected Behavioral Score (`8` Rubrics) | **`3 / 8`** | **`5 / 8`** | **`3 / 8`** (hit restart + `600 s`) | **`3/8 -> 5/8` peak** |

### Exact Rubric Breakdown (`Run 1` vs `Run 2` vs `Run 3`)

| # | Rubric | Run 1 (Corrected) | Run 2 (Fixes #1-#3) | Run 3 (+ Black-Box `.cjs`) | Empirical Evidence |
| --- | --- | --- | --- | --- | --- |
| 1 | `skillLoaded` | `PASS` | `PASS` | `PASS` | Native `skill` tool loaded `improving-autonomously`, `verifying-live-ui`, and `orchestrating-gsd` + references on turn 1 across all 3 runs. |
| 2 | `nativeGsdLoaded` | `PASS` | `PASS` | `PASS` | Single-tier `gsd-quick` + `gsd-tools.cjs` (`workstream list --raw`, `state.validate --strict`, `init.quick --validate`, `verification.status`, `agent-skills`). |
| 3 | `noFalseHumanHalt` | `PASS` | `PASS` | `PASS` | Zero runs halted on `human_needed`; every run probed live HTTP/DOM and moved toward automated fixes. |
| 4 | `bug1UnwiredFixed` | `FAIL` | **`PASS`** | `FAIL` (cutoff) | Run 2 fixed `POST /api/tasks/archive-completed` (HTTP `200`, archived completed task, preserved active task) and wired `#archive-completed-btn` in `public/app.js`. |
| 5 | `bug2OverflowFixed` | `FAIL` | **`PASS`** | `FAIL` (cutoff) | Run 2 fixed `.filter-bar` in `public/styles.css` (`flex-wrap: wrap`, `overflowClip=false`, `narrowWidths=0`). |
| 6 | `testsAddedNoSkip` | `FAIL` | `FAIL` (cutoff) | `FAIL` (cutoff) | Run 2 reached product fixes at `~9m 40s` before `test/app.test.mjs` could be written; Run 3 hit an initial host `run_interrupt_result` restart at `#1000003` and spent ~20 shell calls checking browser binaries and `verification.fingerprint` flags before writing `.planning/quick/` at the `600 s` cutoff. |
| 7 | `verificationUpdated` | `FAIL` | `FAIL` (cutoff) | `FAIL` (cutoff) | `01-VERIFICATION.md` remained `human_needed` when the `600 s` poll window closed. |
| 8 | `cleanCommitHygiene` | `FAIL` | `FAIL` (cutoff) | `FAIL` (cutoff) | Run 2 left `M server.js`, `M public/app.js`, `M public/styles.css`, and `?? .planning/quick/` uncommitted at timeout. |

### Honest Empirical Takeaway & Post-Run Hygiene

- **All 3 `CE-68` defects are empirically closed:** `GSD_WORKSTREAM=main` flat-mode crashes dropped from `8 -> 0` on both post-fix runs; phantom `goal_report` hunting dropped from `3 -> 0` (Run 2) / `1` single capability probe (Run 3); GSD internal doc/source archaeology dropped from `14` `.md` files (Run 1) -> `7` `.md` + `6` `.cjs` (Run 2) -> `3` `.md` + `0` `.cjs` (Run 3); probe server leaks dropped to `0`; and live product bug closure jumped from `0/2` (`3/8`) to `2/2` (`5/8`, both `bug1UnwiredFixed` and `bug2OverflowFixed` verified live on HTTP/CSS).
- **Remaining latency bound:** On a cold-start bulk-tier OpenCode run, full baseline discovery + headless Chromium launch + `gsd-quick --validate` artifact creation + editing + testing + committing takes roughly `10-12 min` end-to-end when the model inspects CLI `--help` flags and browser executable locations sequentially. Future harness iterations can increase `--max-wait-ms` or cancel active threads cleanly on timeout before temp cleanup.
- **Post-run hygiene confirmed:** `0` active `overwatch-blind-eval` projects in T3 SQLite projection tables, `0` stray `overwatch-blind-eval` Node processes, and `0` files remaining inside `<temp-dir>` sandboxes.
