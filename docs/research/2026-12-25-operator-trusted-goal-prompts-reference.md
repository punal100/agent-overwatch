# Operator Trusted Goal Prompts Reference (Sanitized Archive)

- **Captured:** `2026-12-25 17:04 UTC`
- **Source:** Sanitized pattern archive derived from operator-trusted `/goal` prompts (`prompt.md`), redacted for public archival reference (zero secrets, IPs, credentials, private paths, or sibling project identifiers). For the full verbatim sanitized archive of every prompt section, see [`2026-12-27-operator-goal-prompts-sanitized-archive.md`](./2026-12-27-operator-goal-prompts-sanitized-archive.md).
- **Operator Context:** *"I trusted this goal for a session, because it automatically started and managed seperate sessions as well as many subagents, got the work done, but it was for gsd-core type work flow"*
- **Redactions Applied Before Archival (Zero Secrets Policy):**
  - Live dynamic DNS token -> `<REDACTED_DNS_TOKEN>`
  - Public deployment IP/domain/ports -> `<REDACTED_PUBLIC_IP>`, `<REDACTED_HOST>`
  - Local SSH private key path -> `<REDACTED_SSH_KEY_PATH>`
  - Personal router/model provider slug -> `<REDACTED_ROUTER_PROVIDER>` / `<REDACTED_MODEL_A>` / `<REDACTED_MODEL_B>`
  - Local workstation and sibling project paths/names -> `<REDACTED_LOCAL_PATH>/<Project>`, `<REDACTED_REFERENCE_REPO_A>`, `<REDACTED_REFERENCE_REPO_B>`

---

## 1. Quick Status & Research Prompts

```text
can you tell me

1. what is my goal.
2. the current work flow.
3. what is implemented.
4. what is planned(Current Milestone).
5. what is put in backlog(Next Milestone).
```

```text
can you tell me

1. what is my goal.
2. the current work flow.
3. what is working.
4. what is not working.
5. what is blocking.
6. the research we did regarding sensor and navigation strategies
```

```text
pushed few commits since the last commit you read
Review all the Commits,

For Context,
Agent's Last Message
```

```text
Research using web search, documents and forums and then Provide it as citations/references along with summary of it in the Prompt
give next Prompt, The first Line should be Appropriate GSD command, The prompt should be straight forward, Not Verbose and clean, You Refer GSD-Prompt-Conventions-Generic.md for creating prompt, AVOID trying to Teaching the AGENT on how to use GSD or providing GSD as External References, Since the Agent already has GSD reference locally
```

```text
Deploy to Production Linux Container VM
<REDACTED_PUBLIC_IP>:<PORT> -> 22/tcp
<REDACTED_PUBLIC_IP>:<PORT> -> <PORT>/udp
<REDACTED_PUBLIC_IP>:<PORT> -> 39980/tcp
<REDACTED_PUBLIC_IP>:<PORT> -> 443/tcp
ip address for <REDACTED_HOST> updated to <REDACTED_PUBLIC_IP>
dynamic dns token = <REDACTED_DNS_TOKEN>
VM ssh Key "<REDACTED_SSH_KEY_PATH>"
deploy with Full Quality, 60 fps and ssl cert
```

---

## 2. GSD-Core Goal Evolution (V1 -> V5, Automated & Semi-Automated)

### Goal V1 (Automated & Semi-Automated)
- Entry: `/gsd-autonomous` from current `.planning` state through `.planning/REQUIREMENTS.md`.
- Per-phase loop (13 steps): inspect -> discuss/research (Context7 + web search + research subagents) -> resolve design questions autonomously (Semi-Automated: report once & ask) -> plan -> execute -> verify -> gap closure (`/gsd-plan-phase <phase> --gaps`) -> re-research on unclear cause -> repeat until clean -> UI-SPEC iterative image gen/edit refs + screenshot comparison -> advance only after verify -> maintain `.planning` -> step-by-step `git status` + scoped GSD commits (never `git add -A`, never amend/rebase/force-push).
- Exit contract: never accept/defer/skip/waive gaps; re-invoke `/gsd-autonomous` or phase command if it returns early; never end a turn without a productive tool action or genuine blocker; `goal_report` `complete` vs `blocked`.

### Goal V2 (Automated & Semi-Automated)
- Tightened Step 5 (UI phases): UI is part of the requirement, not polish; inherit approved UI-SPECs; generate visual refs ONLY for materially new/changed surfaces (`ui-ux-pro-max` + frontend/design skills); prototype refs = content/layout truth, generated refs = visual-quality target; deterministic Playwright/fixture capture + explicit visual gap closure; functional tests alone do not constitute visual verification.

### Goal V3 (Automated & Semi-Automated)
- Structured into explicit sections: `# Mission`, `# Mode`, `# Scope & Sources`, `# Per-Phase Loop`, `# Decision Checkpoints` (Semi-Automated only: 4 exact stop conditions; batch questions, max 1 consolidated set), `# Milestone Lifecycle` (A–F), `# GSD Tool Quirks to Guard`, `# Commit Rules`, `# Verification & Deferral Rules`, `# Research & Subagents`, `# Continuation & Reporting`.
- Key additions in V3:
  - Active requirement set discovery (live `.planning/REQUIREMENTS.md` else `.planning/milestones/vX.Y-REQUIREMENTS.md`).
  - Deterministic **Planning-Drift Audit (B)** before every phase advance and milestone close: canonical `NN-slug` dirs, recomputed counts from disk, ROADMAP active-milestone heading window, `*-PLAN.md` <-> `*-SUMMARY.md` parity, `MILESTONES.md` honesty, disk-verified `.planning/...` path references after moves/renames, traceability parity, `audit-open` / `init.manager` / `check <phase>`.
  - **Typed Deferral Rule (F):** only written operator deferrals recorded as typed items (what, why, who, when, closing command); never counted as satisfied.
  - **Stale Verification Handling:** `verification_status: stale` refreshed via `/gsd-execute-phase <N>` (not `/gsd-verify-work`).
  - **Explicit Tool-Quirk Guards:** `milestone.complete` STATE resolution, ROADMAP snapshot overwrite, `git rm` live REQUIREMENTS, stale STATE preservation, `phase.complete` regression, `.gsd-allow-shrink` sentinel, no `gsd-tools health`.

### Goal V4 (Automated & Semi-Automated)
- Compressed V3 into tighter, denser bullet syntax while keeping 100% of V3's drift audit, milestone lifecycle, deferral rule, tool quirks, and exit criteria.

### Goal V5 (Automated & Semi-Automated)
- Added stack-specific UI lock inside Step 4 (Tailwind CSS v4 CSS-first `@theme inline`, no `tailwind.config.js`, shadcn CLI only into `frontend/src/components/ui/`, approved design tokens only, no bespoke CSS or hand-written duplicates) while keeping V4's full lifecycle & drift audit intact.

---

## 3. Non-GSD Project Goals (Subagent-First, Thin Coordinator)

### A. `INITIAL-IMPL v1` (~17,000 chars — exceeded 10,000-char prompt limit) -> `INITIAL-IMPL v2` (Slimmed via `AGENTS.md`)
- **Critical Architectural Shift (v1 -> v2):** v1 hit the 10,000-character limit because it embedded machine specs, subagent table, UI rules, security rules, git rules, record templates, and dumb-human review mechanics directly inside the goal prompt. v2 moved all shared standing rules into `AGENTS.md` and kept the `/goal` prompt focused strictly on **Mission, Mode, Coordinator, Scope, Setup, Per-Phase Loop, Per-Task Loop, Scenarios, Gates, and Done**.
- **Thin Coordinator Contract:** Main session NEVER writes code and NEVER reads source files, diffs, or full logs. It dispatches typed subagents (`Planner`, `Executor`, `Verifier`, plus black-box `Dumb human` reviewer) via self-contained path-referenced prompts and reads only `<= 20`-line summaries. After compaction or turn start, main reads ONLY `STATUS.md` and `git log --oneline -15`, resuming at the first unverified task.
- **Role Separation:**
  - `Planner`: reads plan + researches -> writes `PHASE-PLAN.md` (tasks `<= ~400` changed lines each with allowed paths, acceptance criteria, verify commands, UI refs) + updates `COVERAGE.md` / `STATUS.md`.
  - `Executor` (one at a time for shared git index): implements task, runs verify commands, writes `<= 60`-line task SUMMARY, sets `implemented`, makes 1 atomic commit.
  - `Verifier` (fresh instance, never writes product code): reruns commands independently, checks criteria + UI/security contracts, writes `<= 60`-line VERIFICATION, sets `verified` or `failed`. After 2 FAILs, `Planner` diagnoses root cause, re-researches, and re-plans before more code.
- **Honest `EXTERNAL` Classification:** Hardware/external gates recorded with exact future procedure and owner — never marked `PASS`, never silently waived, never blocking software-only phases, and blocking any false `"1.0-MVP"` claim (*"software-complete; release blocked on EXTERNAL rows"*).
- **Black-Box "Dumb-Human" UX Testing:** Automated Playwright video recordings (`1280x800`, `slowMo`, pauses) reviewed 3x by a separate vision-reasoning model playing a first-day technician/operator given ONLY the task card; pass requires >= 2/3 runs with `task_understood`, matching outcome, clear next step, ease >= 4, and zero blockers; real findings become UX tasks (max 4 rounds).
- **Waits:** Always `background_process monitor` or `schedule_wakeup` — never sleep loops.

### B. Side-Quest POC Goals (`POC-A v1` & `POC-B v2`, Automated)
- Compact `/goal` prompts backed by `AGENTS.md` + `PLAN/poc/00-INDEX.md..04-SHOWCASE.md`.
- Fixed ordered task sequence (`POC-T01..T08`, then `POC-T09..T12`), fresh Verifier per task/phase, `<= 3` executor fix rounds before main re-plans, raw-byte credential redaction assertions, non-regression on Phase 1, and committed visual artifacts (contact sheets, E2E snapshots, UI screenshots).

### C. Ask-First & Dirty-Tree Reconciliation Goals (`Ask First` vs `Automated`)
- **Ask-First Asset-Gated Pattern:** Batches concrete asset/visual questions upfront without inventing approval, distinguishing researchable implementation questions (agent resolves) from asset ownership/visual sign-off (operator decides); explicitly states that awaiting operator answers is a handoff pause, not `goal_report blocked`.
- **Dirty-Tree Reconciliation Automated Pattern:** Demonstrates **Setup-phase dirty-tree reconciliation** (a Verifier audits every pre-existing uncommitted file against live runtime behavior before committing or reverting), **on-demand domain skills** referenced from `AGENTS.md`, **mandatory local runtime gate** (editor readback/mocks/Playwright alone are never runtime proof), and **honest partial labeling** (`verified (partial)` for timeboxed realism passes — never bare `"complete"`).

### D. Scoped Multi-Session Workstream Isolation & Patch-Ready Plan-Only Goals
- **Parallel Milestone Isolation (Execute vs Plan-Only):** Hard directory/workstream isolation (flat `.planning/` root vs `--ws <workstream>` under `.planning/workstreams/<workstream>/` with explicit prohibition on modifying `.planning/active-workstream` or sweeping another session's uncommitted files).
- **Read-Only Reference Repo Anchors as Evidence:** Cites read-only reference repositories (`<REDACTED_REFERENCE_REPO_A>`, `<REDACTED_REFERENCE_REPO_B>`) as structural evidence rather than trusted implementation — requiring every proposed reuse to be verified against the live codebase and current official SDK docs (never wholesale copying).
- **Strict Patch-Ready Plan-Only Mode & Honest Timeboxed Scheduling:**
  - Prohibits execution, builds, tests, servers, and application code edits; runs strictly discuss -> research -> plan -> plan-check using separated GSD subagent roles (`gsd-phase-researcher`, `gsd-planner`, `gsd-plan-checker`, never collapsed inline).
  - Reconciles stale `STATE.md`/`state.json` from `ROADMAP.md` and disk artifacts (using a separate worktree if running concurrently with an active implementation session).
  - Embeds patch-ready detail directly in `PLAN.md`: exact target files, code anchors, signatures, data flow, wire formats, focused tests, dependencies, file-overlap risks, and rollback points.
  - Produces a dependency graph and honest timeboxed critical-path schedule from real prerequisites, applying explicit scope cuts that keep unmet items `pending` rather than dropping verification gates to fit a deadline.
