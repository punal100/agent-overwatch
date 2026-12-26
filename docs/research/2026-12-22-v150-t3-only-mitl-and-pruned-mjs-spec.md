# Agent Overwatch v1.5.0 — 2026 T3-Only, Man-in-the-Loop, Positive Prompting & Lean Tooling Spec

- **Captured (UTC):** `2026-12-22T12:39Z` (from 2026-12-22 real-world supervision audit & live project updates)
- **Authority:** Verbatim operator directives `P31`, `P32`, `P33` recorded on `feat/v1.5.0` (`docs/reference/requirements/operator-words.md`, HEAD `43892d0`); `main` remains clean shipped `v1.4.0 @ 4908800`.
- **Status:** Ready to implement on `feat/v1.5.0` when the operator authorizes the next `agent-overwatch` release wave (zero code mutations executed yet beyond `operator-words.md` and `AGENTS.md`).

---

## 1. Strict Separation: Man-in-the-Loop (Default) vs. AFK / Unattended (Opt-In Only)

- **Default mode is interactive (Man-in-the-Loop):** Operators are not AFK 24/7. Keep recurring T3 scheduled wakeups paused (`enabled: false`) during active interactive sessions.
- **No mode baggage inside interactive prompts (`Pink Elephant` fix):** Keep interactive/AFK separation strictly in **navigation headers** (`INDEX.md`, `ALL-PROMPTS.md`, `supervisor-workflows/SKILL.md` Part A vs. Part B) and standing skills — keep phrases like `(man-in-the-loop mode)` and `(keep recurring AFK schedules paused)` out of copy-paste interactive prompts `01`–`07`.
- **Upgraded Primary Loop (`01` / `supervision-check`):** Replace light delta-only checks with a single-turn **Interactive Adversarial Audit & Steer** pass that catches real bugs, weak/tampered tests, hidden/unwired features, hardcoded internal IDs, and stalled lanes on exact `HEAD` and steers immediately (no forced 2-turn dance with read-only `02`).
- **Strictly separate `08` (`afk-autonomous-handoff`):** The sole prompt/workflow that opts into enabling one root-bound scheduled supervisor for `<TIME WINDOW>` (to be paused again on return).
- **Optional 1-line modifiers (`modifiers.md`):** Include both `Strict Read-Only Override` (add to `01` to inspect before steering) and `Steer Verified Gaps Immediately` (add to `02` to steer in the same turn), alongside deadline, selective external-oracle delusional floor/shrink, fresh critic, visual archive, and Drive sync modifiers.

## 2. Version-Free Canonical Roots (Zero Magic Version Folders)

- Promote active prompts and Web skills directly to canonical roots (`_AI/_Prompts/`, `_AI/_Web-Skills/`) and tuck prior versions under `archive/` (`archive/v1/`, `archive/v2/`, `archive/v3/`) so agents reading a folder immediately see active prompts/skills instead of guessing magic `vN` folders.
- Ship `agents-md-templates/` directly inside the prompt kit with 5 lean, 100%-positive starter `AGENTS.md` templates by project type:
  1. `01-fullstack-web-app.md` (`~44` lines)
  2. `02-ml-cv-gpu-pipeline.md` (`~41` lines)
  3. `03-systems-native-desktop.md` (`~40` lines)
  4. `04-cli-library-sdk.md` (`~34` lines)
  5. `05-minimal-solo-prototype.md` (`~24` lines)

## 3. T3 Code Only & Agent-Side Domain Naming

- **T3 Code only across active surfaces:** Strip legacy harness/provider brand names and private model slugs from active skills (`orchestrator/skills/`), templates (`harness/templates/`), workflows, and prompts. Keep single-canonical `AGENTS.md` wording.
- **Stop Web and T3 sessions from injecting internal IDs into spawned artifacts:** Encode explicitly in `AGENTS.md` templates, `t3-code-agent`, and `overwatch-orchestrator` that supervising and orchestrating sessions must name spawned threads, git branches, and commit subjects strictly by domain semantics (free of internal prompt/wave/step IDs), keeping provenance strictly in comments and `docs/`.

## 4. 2026 Research-Backed Prompting, Auditing & Verification Standards

Grounded in 2026 empirical studies (`ETH Zurich` context-file eval, `Vercel` pointer-table `100%` vs `53%`, `Red Hat` / `Boring Floor` deletion-test `AGENTS.md`, `Kajda` / `Wiegold` positive framing / Pink Elephant fix, `arXiv:2606.26300v1` *The Verification Horizon*, `TESTJACK` reward-hacking evals, `Anthropic` *Effective Harnesses*):

1. **100% positive framing** in `AGENTS.md`, skills, and copy-paste prompts (zero negated rules that prime forbidden behaviors).
2. **Sprint Acceptance Contracts before editing:** Stage concise `.cache/briefs/<lane>.md` contracts naming Objective, Target Files, fast mechanical hygiene gates, runnable acceptance commands, intact thresholds, visual proof requirements, and Completion Conditions; dispatch via column-zero `/goal ` pointers (`< 4,000` chars, U-shaped attention).
3. **Test-oracle integrity & witness tests:** Keep grading harnesses and pass/fail thresholds read-only during implementation; pair every bug fix with a requirement-grounded witness test that fails on broken code and passes on the real fix; verify completed milestones in a **fresh read-only critic context** (`interactionMode: "plan"`, separate from the writer trace) using a **fail-closed evidence rubric** with an explicit **what remains unverified** section.
4. **Baseline-bisect & anti-sycophancy first:** Inspect our own pipeline scripts, intermediate artifacts, and exact diffs against the last known-good baseline before blaming data, models, or hardware; verify premises independently and push back directly on flawed hypotheses.
5. **Non-destructive Drive `results/` archiving:** Write fresh runs to new dated `results/YYYY-MM-DD-<label>/` folders (`_COMPLETE.json` last) and move superseded runs under `results/archive/` rather than overwriting in place.

## 5. Fix Missing Auto-Rotation in Scheduled Supervisors

- **Root cause found live on `2026-12-22`:** T3 Code has no built-in auto-rotation daemon, and `init-t3-supervisor` playbooks + `schedule_task.prompt` omitted any explicit `itemCount >= 1,000` rotation check while hard-pinning driver thread IDs — causing long-running sessions to grow to `4,958–7,333` items and suffer severe context rot (ignoring updated `AGENTS.md`).
- **Required v1.5.0 fix:** Embed an explicit rotation gate directly inside `init-t3-supervisor` (`orchestrator/skills/supervisor-workflows/references/init-t3-supervisor.md`), `harness/skills/overwatch-cron-sweep/`, and `schedule_task.prompt` templates: at every `0`-child milestone where a persistent orchestrator/driver reaches `itemCount >= 1,000` (or compacts), write `_handoff/HANDOFF.md`, launch a fresh successor with a domain-named title and `< 4,000`-char `/goal ` pointer, confirm the successor is `running` via `t3_thread_list`, update `state.json`, and settle the outgoing thread.

## 6. Prune Unused `.mjs` Scripts — Keep Only Mechanically Useful Tools

Empirical audit across real projects (`2026-12-22`) proved that prose rules in `AGENTS.md` lose to long contexts while **fast mechanical gates win** (`0` internal-ID violations once enforced via script), whereas several old CLI wrappers (`~3.7K LOC` per repo) went completely unused after T3 Code MCP + direct `rclone`:

- **Retire / drop from default T3 install (`TOOL_FILES` / `T3_CORE_TOOL_FILES`):**
  - `t3-ctl.mjs` (`1,482` LOC — superseded by T3 Code MCP)
  - `drive-code-sync.mjs` (`1,772–1,909` LOC — superseded by direct single-flight `rclone` + `rclone check`)
  - `query-reqs.mjs` (`175–180` LOC — superseded by direct targeted reads of lean `operator-words.md` & `REQUIREMENTS.md`)
  - `code-outline.mjs` (`233` LOC — drop from default core; offer opt-in UI token hygiene check only for frontend repos)
- **Keep / promote as the lean default T3 toolset (wired into `package.json` `check:hygiene`):**
  - `record-prompt.mjs` (Rank-1 verbatim `operator-words.md` + `< 15 KiB` auto-archiver)
  - `record-requirement.mjs` (Rank-2 lean `REQUIREMENTS.md` + typed archive helper)
  - `check-internal-ids.mjs` (new portable, stack-agnostic mechanical internal-ID hygiene gate modeled on live production gates)
  - `audit-guard.mjs` / `docs-and-schema-audit.mjs` + `privacy-scan.mjs` (fast `< 5s` doc/link/leak/privacy gate — including flagging `scheduled-task:` IDs, legacy harness names, and bloated `> 45 KB` active `PROMPT-INFERENCES.md` or orphaned EOF rows in `REQUIREMENTS.md`)
  - `fs-git-safety.mjs` & `harness-config.mjs` (shared zero-dep safety & config libs)
- **Verify `docs/progress/` hygiene in `audit-guard.mjs`:** Enforce `< 5 KB` active `GOAL.md`/`TODO.md`, `<= 45 KB` active `PROMPT-INFERENCES.md`, `0` live T3 `scheduled-task:` IDs, `0` legacy harness/model-slug leaks in active progress docs, and valid `REQUIREMENTS.md` section ordering.
