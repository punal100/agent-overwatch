<!-- Generated deterministically by scripts/build-and-check.mjs -->
# All Gemini Web Supervisor Prompts

Web-chat-only copy-paste sheet (11 prompts) compiled from [`INDEX.md`](INDEX.md). Paste these into Gemini Web chat only (pure 1-click or edit Line 2 only); for T3 Code `/goal` threads, open [`ALL-T3-GOALS.md`](ALL-T3-GOALS.md).

Keep secrets, API keys, tokens, `.env` values, SSH private keys, and credential-bearing URLs redacted and excluded from output and commits.

## Quick Jump

- [`takeover` — Fresh Web Chat Takeover & Pointer Handoff](#takeover--fresh-web-chat-takeover--pointer-handoff)
- [`status-steer` — Interactive Status, Realistic ETAs & Safe Steer](#status-steer--interactive-status-realistic-etas--safe-steer)
- [`truth-ro` — Strict Read-Only Ground-Truth Inventory](#truth-ro--strict-read-only-ground-truth-inventory)
- [`discuss-ro` — Grounded Read-Only Discussion Until Approved](#discuss-ro--grounded-read-only-discussion-until-approved)
- [`dispatch-goal` — Dispatch a T3 Code GSD Goal from Web](#dispatch-goal--dispatch-a-t3-code-gsd-goal-from-web)
- [`unattended-launch` — Pre-Autonomous Sweep & Unattended Window Launch](#unattended-launch--pre-autonomous-sweep--unattended-window-launch)
- [`debrief` — Return Debrief, Queue Cleanup & Read-Only Audit](#debrief--return-debrief-queue-cleanup--read-only-audit)
- [`fleet-rotate` — Rebalance T3 Fleet/GPUs & Rotate Aging Threads](#fleet-rotate--rebalance-t3-fleetgpus--rotate-aging-threads)
- [`web-research` — Cited Research to Evergreen docs/research/ & Drive](#web-research--cited-research-to-evergreen-docsresearch--drive)
- [`drive-sync` — GSD-Aligned Google Drive Mirror & Parity Check](#drive-sync--gsd-aligned-google-drive-mirror--parity-check)
- [`visual-audit` — Screenshot-First Visual & UI Audit](#visual-audit--screenshot-first-visual--ui-audit)

---

## takeover — Fresh Web Chat Takeover & Pointer Handoff

**When to use:** Starting a brand-new Gemini Web supervisor chat (edit only Line 2 `Project:` in Block A), or pasting Block B as-is to emit a `<= 20`-line pointer handoff before rotating out of a long chat.

### A. Start a Brand-New Project Chat

```text
@LocalPC @T3 Code @gsd-t3-cockpit @drive-research-sync
Project: [PROJECT_NAME]

Lock this chat exclusively to the project named on Line 2, resolving its local repo root and Google Drive mirror from live workspace state.
Resume strictly from live disk truth using Thin-Coordinator isolation, keeping bulk source reads, full diffs, and raw logs inside subagents or T3 workers returning compact `<= 20`-line summaries.

Run one batched Windows PowerShell 5.1 read-only check via `run_command` to inspect:
1. `git branch --show-current`, `git status --short`, `git log --oneline -15`, and `git worktree list`.
2. `.planning/STATE.md`, `.planning/ROADMAP.md`, and recent `docs/research/README.md` entries.
3. Active requirement source: live `.planning/REQUIREMENTS.md` when present, else the active milestone's archived requirements file under `.planning/milestones/`.
4. `gsd-tools.cjs` `validate health`, `validate consistency`, `audit-open`, and `init manager`.
5. Active T3 Code threads, `t3_queue` contents, and model entries from gitignored `.agents/local/models.json` (fallback: global `~/.agents/models.json`) available for dispatch.

Open your reply with `Verified against:` listing checked paths, commands, and short HEAD SHA, then report concisely:
- Branch, short HEAD SHA, working-tree cleanliness, and active worktrees.
- Active milestone, current phase, requirement progress, and any open gaps, typed deferrals, or `EXTERNAL` rows recording gate, reason, exact unblock command, and owner.
- Queue state, flagging any stale `t3_queue` items ready to clear.
- Single recommended next action and Web prompt ID, plus matching T3 `/goal` template from `Drive _AI/Prompts/ALL-T3-GOALS.md` when dispatching.

Done when: live repo state, `.planning/STATE.md`, `git log --oneline -15`, GSD health, queue state, and one concrete next action are reported under `Verified against:`.
```

### B. Rotate Out of a Long Chat

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and its Google Drive mirror.
Verify current repo HEAD, `.planning/STATE.md`, and `git log --oneline -15` first.
Open your reply with `Verified against:` listing checked paths, commands, and short HEAD SHA, then emit a strict `<= 20`-line copy-paste starter prompt for a brand-new Gemini Web chat. Begin Line 1 of the emitted starter prompt with leading at-sign mentions for LocalPC, T3 Code, gsd-t3-cockpit, and drive-research-sync, and set Line 2 to `Project:` for the locked project.

Include only compact pointers inside the `<= 20`-line handoff block:
- Locked project name, resolved repo root path label, active branch, and short HEAD SHA.
- Active milestone, current phase, and exact active requirements file path.
- Exact `.planning/STATE.md`, `.planning/`, and `docs/research/` paths for the fresh chat to inspect alongside `git log --oneline -15`.
- Active T3 Code threads, worktrees, and confirmed-clean `t3_queue` state.
- Open operator decisions, typed deferrals, or `EXTERNAL` rows recording gate, reason, exact unblock command, and owner.
- Single next operational Web prompt ID to run after takeover (status-steer, debrief, dispatch-goal, unattended-launch, fleet-rotate, drive-sync, or visual-audit — omit takeover itself).
Keep full logs and file contents on disk so the starter handoff stays compact and pointer-only.

Done when: a ready-to-paste `<= 20`-line pointer handoff starting on Line 1 with leading at-sign mentions for LocalPC, T3 Code, gsd-t3-cockpit, and drive-research-sync is emitted under `Verified against:`.
```

---

## status-steer — Interactive Status, Realistic ETAs & Safe Steer

**When to use:** Everyday 1-click check-in (paste as-is, optionally appending a brief steer note underneath) to inspect repo HEAD, GSD health, active T3 threads/queues/worktrees, and remote GPUs, receive grounded ETAs, and execute safe reversible steers while holding irreversible actions for approval.

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and its Google Drive mirror; honor any operator steer note appended after this block.

Run 1–2 batched Windows PowerShell 5.1 calls via `run_command`, keeping heavy diffs and raw logs summarized in `<= 20` lines via Thin-Coordinator isolation, to inspect:
1. Git state: `git branch --show-current`, `git status --short`, `git log --oneline -15`, and `git worktree list`.
2. GSD state & health: `.planning/STATE.md`, `.planning/ROADMAP.md`, active requirement source (live `.planning/REQUIREMENTS.md` when present, else the active milestone's archived requirements file), and `gsd-tools.cjs` `validate consistency`, `validate health`, `audit-open`, and `init manager`.
3. T3 Code fleet & models: active T3 threads, `t3_queue` items, assigned worktrees, and gitignored `.agents/local/models.json` (fallback: global `~/.agents/models.json`).
4. Remote GPU/SSH fleet when active: one batched `ssh` probe per configured host alias for `nvidia-smi`, disk space, and live workers.

Steering & Safety Rules:
- Execute safe reversible steers directly when operator intent is clear: clear completed or stale `t3_queue` entries, keep every dispatched T3 `/goal` message strictly under `4,000` characters with an explicit `modelSelection` read verbatim from `.agents/local/models.json` (fallback: global `~/.agents/models.json`) using templates from `Drive _AI/Prompts/ALL-T3-GOALS.md`, and emit an exact ledger of executed mutations if a tool-call cap hits. Because passive steers on busy T3 sessions can queue indefinitely in `t3_queue`, interrupt and force-send or launch a fresh file-disjoint T3 session in an isolated worktree when redirecting a busy or wedged thread instead of stacking queued steers.
- Hold `git push`, merges to the default branch, release tags, destructive deletes, and paid quota spend for explicit operator approval.
- Apply the honest `EXTERNAL` guard: record gate, reason, exact unblock command, and owner, and report `software-complete; release blocked on EXTERNAL rows` while any `EXTERNAL` row remains open.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, and active T3 thread IDs, then report:
- **Verified Bugs, Gaps & Unverified Items First:** Real defects, `stale` verifications, queue/worktree issues, and unverified claims before listing passes.
- **Live Status & Realistic ETAs:** Exact HEAD, active milestone/phase, T3 thread progress, GPU/SSH status, and grounded ETA ranges with unknowns marked explicitly.
- **Safe Steers Executed & Approval Holds:** Reversible actions already executed plus any irreversible or paid actions waiting for approval.

Done when: exact HEAD, GSD health, T3 fleet/queue/worktree/GPU status, verified gaps-first report, realistic ETAs, and executed safe steers or approval holds are reported under `Verified against:`.
```

---

## truth-ro — Strict Read-Only Ground-Truth Inventory

**When to use:** Pure 1-click read-only 5-section ground-truth inventory across bugs/gaps, `.planning/` + `operator-words.md`, T3 fleet/GPUs, docs/tests/Drive parity, and `EXTERNAL` gates while holding all edits, T3 launches, and Drive writes until approved.

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and its Google Drive mirror.
Keep this turn strictly read-only: hold all repository edits, T3 steers or thread launches, queue mutations, and Google Drive writes until explicit operator approval.

Run 1–2 batched Windows PowerShell 5.1 read-only calls via `run_command`, keeping bulk reads and raw logs summarized in `<= 20` lines via Thin-Coordinator isolation, to inspect:
1. Git & verification artifacts: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, and latest test/verification summaries on disk.
2. GSD & operator requirements: `.planning/STATE.md`, `.planning/ROADMAP.md`, active requirement source (live `.planning/REQUIREMENTS.md` when present, else the active milestone's archived requirements file), `docs/reference/requirements/operator-words.md` when present, and `gsd-tools.cjs` `validate consistency`, `validate health`, `audit-open`, and `init manager`.
3. T3 fleet, queues & remote GPUs: active T3 threads, `t3_queue` items, worktree state, and when active one batched `ssh` probe per configured host alias for `nvidia-smi`, disk space, and live workers.
4. Docs, research & read-only Drive parity: canonical docs, `docs/research/README.md`, and read-only `rclone check --one-way --size-only` solely when `(Get-Process rclone -ErrorAction SilentlyContinue).Count -eq 0`.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, and rclone/SSH exit codes, then deliver this exact 5-section ground-truth inventory:
1. **Verified Bugs, Regressions & Unwired Gaps:** Real runtime, wiring, test, or UI defects and unverified items first.
2. **`.planning/` & `operator-words.md` Coverage:** Validated vs open vs drifted requirements, `stale` verifications, typed deferrals, and any unaddressed items in `operator-words.md`.
3. **Active Fleet, Worktrees & GPU Health:** Active T3 threads, `t3_queue` items, worktree cleanliness, and remote GPU/SSH status.
4. **Docs, Tests & Drive Parity:** Test freshness, canonical doc and evergreen `docs/research/` coverage, and read-only Drive parity status.
5. **Open `EXTERNAL` Gates & Recommended Next Actions:** Every open `EXTERNAL` row recording gate, reason, exact unblock command, and owner (reporting `software-complete; release blocked on EXTERNAL rows` when applicable) and prioritized next actions awaiting approval.

Done when: all 5 ground-truth sections are verified from live repo, GSD, fleet, and Drive state with zero repo edits, zero T3 steers/launches, and zero Drive writes under `Verified against:`.
```

---

## discuss-ro — Grounded Read-Only Discussion Until Approved

**When to use:** Exploring an architecture, product, requirement, or workflow question (edit only Line 2 `Topic:`) grounded in live repo code, `.planning/`, `docs/research/`, and official docs via Web search while holding all edits, T3 launches, and Drive writes until approved.

```text
@gsd-t3-cockpit
Topic: [TOPIC]

Assume the active locked project and keep this turn strictly read-only: hold all code edits, `.planning/` writes, T3 thread launches or steers, and Google Drive writes until explicit operator go-ahead.

Grounding Steps:
1. Run one batched Windows PowerShell 5.1 read-only check via `run_command`, keeping bulk reads summarized in `<= 20` lines, to inspect `git branch --show-current`, short HEAD SHA, `.planning/STATE.md`, `.planning/ROADMAP.md`, active requirement source (live `.planning/REQUIREMENTS.md` when present, else the active milestone's archived requirements file), relevant `docs/research/` reports, and targeted source anchors for the Line-2 topic.
2. For external libraries, frameworks, APIs, or tool behavior, verify official documentation and changelogs first via live Web search, treating training weights as a hypothesis and verifying negative claims against official docs before asserting them.

Open your reply with `Verified against:` listing checked repo files, short HEAD SHA, and official doc URLs, then present:
- **Grounded Context:** What live code, `.planning/`, and `docs/research/` currently implement or constrain.
- **Concrete Tradeoffs:** Viable options compared across correctness, complexity, risk, reversibility, and requirement fit.
- **Risks & Unknowns:** Integration edges, wiring risks, assumptions to confirm, and any `EXTERNAL` dependencies.
- **Crisp Recommendation:** One clear recommended path and exact next Web prompt or action ready to execute once approved.

Done when: the Line-2 topic is analyzed from live repo truth and official docs with concrete tradeoffs, risks, and one crisp recommendation while holding all edits, T3 launches, and Drive writes under `Verified against:`.
```

---

## dispatch-goal — Dispatch a T3 Code GSD Goal from Web

**When to use:** Launching a T3 Code `/goal` thread from Gemini Web (edit only Line 2 `Goal:` and `Focus:`) after verifying live `.planning/` state, clearing `t3_queue`, and reading an explicit `modelSelection` from `.agents/local/models.json` (fallback: global `~/.agents/models.json`).

```text
@gsd-t3-cockpit
Goal: [goal-auto | goal-semi | goal-ask-first | goal-plan | drift-close] | Focus: [SCOPE]

Assume the active locked project and its configured worktrees or GSD workstreams. Dispatch the Line-2 goal template from `Drive _AI/Prompts/ALL-T3-GOALS.md` scoped to the Line-2 focus, isolating concurrent work in a dedicated worktree or `--ws` workstream.

Pre-Flight Verification & Launch Steps:
1. **Verify live repo, GSD state & queue:** Run one batched Windows PowerShell 5.1 check via `run_command` to inspect `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `.planning/STATE.md`, `.planning/ROADMAP.md`, active requirement source (live `.planning/REQUIREMENTS.md` when present, else the active milestone's archived requirements file), `gsd-tools.cjs` `validate health`, `validate consistency`, `audit-open`, `init manager`, active T3 Code threads, `t3_queue` contents, and gitignored `.agents/local/models.json` (fallback: global `~/.agents/models.json`).
2. **Clear stale queue items:** Inspect `t3_queue` before launching and clear any completed or stale queued entries so the new run starts with a clean queue.
3. **Select harness & explicit `modelSelection`:** Choose the harness matching the template (`opencode` for heavy autonomous execution in `goal-auto` or `goal-semi`; `antigravity` or `opencode` for `goal-ask-first`, `goal-plan`, or `drift-close`) and read an exact `modelSelection` string verbatim from `.agents/local/models.json` (falling back to global `~/.agents/models.json`).
4. **Assemble & dispatch the T3 `/goal` thread:** Load the Line-2 template from `Drive _AI/Prompts/ALL-T3-GOALS.md`, populate its Line-2 target and gate or workstream line when launching `goal-ask-first` or `goal-plan`, keep Line 1 at column 0 starting with `/goal `, keep the dispatched T3 `/goal` message strictly under `4,000` characters, and launch the T3 Code thread scoped strictly to its assigned worktree or workstream. When redirecting a busy or wedged T3 thread, interrupt and force-send or launch a fresh file-disjoint T3 session instead of stacking passive queued steers in `t3_queue`.
5. **Confirm launch health:** Verify the new thread started cleanly with the intended harness, `modelSelection`, and clean `t3_queue`.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, and dispatched T3 thread ID, then report:
- Dispatched T3 thread ID, harness, exact `modelSelection`, template ID, and worktree or workstream.
- Active milestone, current phase, and verified pre-flight GSD health status.
- Any stale `t3_queue` entries cleared plus open blockers, typed deferrals, or `EXTERNAL` rows recording gate, reason, exact unblock command, and owner.

Done when: pre-flight `.planning/STATE.md`, `git log --oneline -15`, and `t3_queue` cleanup pass, the T3 `/goal` thread is live with an explicit `modelSelection`, and launch details are reported under `Verified against:`.
```

---

## unattended-launch — Pre-Autonomous Sweep & Unattended Window Launch

**When to use:** Running a pre-flight sweep and launching an unattended autonomous T3 Code window (edit only Line 2 `Window:`, `Mode:`, and `Focus:` — for instance `overnight 6h` or `until 08:00 local`, choosing `plan-first` to pause for `go` or `direct` to launch immediately).

```text
@gsd-t3-cockpit @drive-research-sync
Window: [DURATION] | Mode: [plan-first | direct] | Focus: [SCOPE]

Assume the active locked project and its Google Drive mirror. Apply the Line-2 window, launch mode (`plan-first` holds all T3 launches and schedules until the operator replies `go`; `direct` executes pre-flight and launches immediately), and target focus using templates from `Drive _AI/Prompts/ALL-T3-GOALS.md`.

Pre-Flight Sweep & Launch Steps:
1. **Clean root tree & queue hygiene:** Run one batched Windows PowerShell 5.1 check via `run_command` to verify clean root `git status --short`, `git branch --show-current`, `git log --oneline -15`, `git worktree list`, active T3 threads, and `t3_queue` (clearing completed or stale queued entries).
2. **GSD health & resource headroom:** Verify `.planning/STATE.md`, `.planning/ROADMAP.md`, active requirements (live `.planning/REQUIREMENTS.md` when present, else the active milestone's archived requirements file), `gsd-tools.cjs` `validate consistency`, `validate health`, `audit-open`, and `init manager`, plus free local disk/RAM, `(Get-Process rclone -ErrorAction SilentlyContinue).Count -eq 0`, and when remote GPUs are used one batched `ssh` probe per configured host alias for `nvidia-smi` and `df -h /`.
3. **Explicit models & file-disjoint isolation:** Read exact `modelSelection` strings verbatim from gitignored `.agents/local/models.json` (falling back to global `~/.agents/models.json`). Partition concurrent goals onto strictly file-disjoint worktrees or GSD workstreams using `--ws`.
4. **Mode gate & dispatch:** In `plan-first` mode, present the complete launch manifest and pause until the operator replies `go`. In `direct` mode or after `go`, dispatch each T3 `/goal` thread from `Drive _AI/Prompts/ALL-T3-GOALS.md` with column-0 `/goal ` on Line 1 and confirm every launched thread reports `running`.
5. **Optional root-bound watchdog:** When the operator requests a watchdog, arm one opt-in root-bound scheduled watchdog expiring at the end of the Line-2 window; hold `git push`, merges to the default branch, release tags, destructive deletes, and paid quota spend for operator approval.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, disk/RAM/GPU headroom, and T3 thread IDs, then report:
- Pre-flight verdicts for clean root tree, cleared `t3_queue`, GSD health, and disk/RAM/GPU headroom.
- Exact active or staged T3 thread IDs, harnesses, verbatim `modelSelection`, templates, worktrees/workstreams, and disjoint scopes.
- Armed watchdog schedule ID and window expiry when requested, plus the return command: run `debrief` on return to switch recurring schedules to `enabled: false` first and audit landed commits.

Done when: pre-flight sweep passes cleanly, file-disjoint T3 `/goal` threads with explicit `modelSelection` are staged for `go` (`plan-first`) or confirmed `running` (`direct`), any opt-in watchdog expiry is confirmed, and the return `debrief` command is reported under `Verified against:`.
```

---

## debrief — Return Debrief, Queue Cleanup & Read-Only Audit

**When to use:** Pure 1-click return debrief after an autonomous or unattended run to pause active recurring schedules first, inspect landed work, clear stale `t3_queue` items, and audit GSD health before dispatching the next step.

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and its Google Drive mirror.
Keep repository source files and `.planning/` artifacts read-only during this debrief, and use Thin-Coordinator isolation so large diffs and raw logs stay summarized in `<= 20` lines.

Step 1 — **Pause active recurring autonomous schedules first:** Inspect active recurring schedules, set every active autonomous watchdog or recurring run schedule to `enabled: false`, and re-verify the schedule list to confirm zero autonomous watchdogs remain firing before auditing the repository.

Step 2 — Run one batched Windows PowerShell 5.1 inspection via `run_command`:
1. Git activity: `git branch --show-current`, `git status --short`, `git log --oneline -15`, and `git worktree list`.
2. GSD state & integrity: read `.planning/STATE.md` and run `gsd-tools.cjs` `validate consistency`, `validate health`, `audit-open`, and `init manager`.
3. Active requirement source: read live `.planning/REQUIREMENTS.md` when present, else the active milestone's archived requirements file, cross-checked against the latest phase `SUMMARY.md`, `VERIFICATION.md`, and `UI-REVIEW.md`.
4. T3 Code threads and `t3_queue`: list queued items, confirm which ones are completed or stale, and clear stale `t3_queue` entries so fresh turns start with a clean queue.
5. Remote GPU/SSH fleet when remote jobs ran: run a single batched `ssh` probe per configured host alias for `nvidia-smi`, disk space, and active workers.

Open your reply with `Verified against:` listing checked schedule list, paths, commands, and short HEAD SHA, then deliver a structured return debrief:
- **Schedules Paused:** Active recurring autonomous schedules switched to `enabled: false` and confirmed paused on re-check.
- **Landed:** Commits, verified phases, and closed requirements recomputed from disk.
- **In Progress / Blocked:** Exact blocker evidence, `stale` verifications with refresh path via `/gsd-execute-phase`, typed deferrals, and open `EXTERNAL` rows recording gate, reason, exact unblock command, and owner. Report `software-complete; release blocked on EXTERNAL rows` whenever all local software gates pass while any `EXTERNAL` row remains open.
- **Queue & Worktree Hygiene:** Stale `t3_queue` entries cleared and worktree cleanliness.
- **Drift & Health Verdict:** Findings from `validate consistency`, `validate health`, `audit-open`, and `init manager`.
- **Next Single Step:** Exact recommended Web prompt ID, matching T3 `/goal` template from `Drive _AI/Prompts/ALL-T3-GOALS.md` when dispatching, and target `modelSelection` from `.agents/local/models.json` (fallback: global `~/.agents/models.json`).

Done when: active recurring autonomous schedules are paused (`enabled: false`) and re-verified, landed commits, `.planning/STATE.md`, `git log --oneline -15`, cleaned `t3_queue` state, honest `EXTERNAL` status, GSD health verdicts, and one concrete next step are reported under `Verified against:`.
```

---

## fleet-rotate — Rebalance T3 Fleet/GPUs & Rotate Aging Threads

**When to use:** Pure 1-click fleet audit across active T3 Code threads and remote GPU/SSH hosts to harvest findings from settled threads, rotate aging threads with successor confirmation, clear stale `t3_queue` items, and rebalance idle hosts.

```text
@gsd-t3-cockpit

Assume the active locked project and audit all active T3 Code threads and configured remote GPU/SSH hosts.

Fleet Audit, Rotation & Rebalance Steps:
1. **Inspect T3 fleet & queues:** Run one batched Windows PowerShell 5.1 check via `run_command` to inspect `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, gitignored `.agents/local/models.json` (fallback: global `~/.agents/models.json`), and all active T3 threads (`itemCount`, live status, model tier, assigned worktree, and `t3_queue` items).
2. **Inspect remote GPU/SSH hosts when active:** Run one batched `ssh` probe per configured host alias checking `hostname`, `nvidia-smi --query-gpu=name,utilization.gpu,memory.used,memory.total --format=csv,noheader`, active worker PIDs/lockfiles, and `df -h /`.
3. **Harvest durable findings:** Extract landed commit SHAs, verified artifact paths, open gaps, and `EXTERNAL` rows from settled or aging threads into compact `<= 20`-line summaries reconciled against `.planning/STATE.md` and `git status --short`.
4. **Rotate aging or wedged threads safely (`freshSession != itemCount` & interrupt/force-send):** Because passive steers on busy T3 sessions can queue indefinitely in `t3_queue`, interrupt and force-send or launch a fresh file-disjoint T3 session when redirecting a busy or wedged thread instead of stacking queued steers, keeping every dispatched T3 `/goal` message strictly under `4,000` characters. Because `freshSession: true` resets provider context only while T3 `itemCount` keeps growing, rotate each aging or high-`itemCount` thread cleanly by launching a fresh successor thread first with an explicit `modelSelection` read verbatim from `.agents/local/models.json` (fallback: global `~/.agents/models.json`), fresh `.planning/STATE.md` and `git log --oneline -15` pointers, and the same isolated worktree or workstream; confirm the successor reports `running` before settling the predecessor.
5. **Clear stale queues, apply hysteresis & rebalance idle hosts:** Remove completed or stale `t3_queue` entries, clear orphaned lockfiles solely after confirming zero live worker PIDs, apply Provider-Blip Hysteresis (verify `orchestrator_capabilities` and spend `1` clean retry before failing `bulk` lanes over to `high-reasoning`), and dispatch queued file-disjoint work onto idle hosts or threads while holding `git push`, default-branch merges, release tags, destructive deletes, and paid quota spend for operator approval.

Open your reply with `Verified against:` listing short HEAD SHA, T3 thread IDs, SSH host aliases, and UTC timestamp, then report:
- **T3 Thread Table:** Thread ID, status, `itemCount`, model tier, worktree, and action (`kept`, `harvested`, `rotated` with successor ID, or `settled`).
- **Remote GPU/SSH Table:** Host alias, GPU utilization/VRAM, disk free, lockfile/worker state, and rebalance action.
- **Queue & Blocker Summary:** Stale `t3_queue` entries cleared and any open blockers or `EXTERNAL` rows recording gate, reason, exact unblock command, and owner.

Done when: all active T3 threads and remote GPU/SSH hosts are inspected, durable findings are harvested, every rotated successor is confirmed `running` before predecessor settlement, stale `t3_queue` items are cleared, idle hosts are cleanly rebalanced, and full fleet state is reported under `Verified against:`.
```

---

## web-research — Cited Research to Evergreen docs/research/ & Drive

**When to use:** Running authoritative live Web research (edit only Line 2 `Topic:`) with official documentation and changelogs first, persisting a dated report under `docs/research/`, and mirroring 1:1 to Google Drive.

```text
@drive-research-sync @gsd-t3-cockpit
Topic: [TOPIC]

Assume the active locked project and its Google Drive mirror. Research the Line-2 topic and write a dated slugged Markdown report under `docs/research/`.

Execution Steps:
1. **Run live Web research with official documentation first:**
   - **Primary sources first:** Search official documentation, changelogs, release notes, migration guides, and primary vendor specifications via live Web search.
   - **Ecosystem evidence second:** Search benchmarks, security advisories, production pitfalls, and upstream issue trackers via live Web search.
   Treat training weights as a hypothesis to verify against live sources, verify negative claims against official docs before asserting them, and resolve researchable technical questions autonomously before escalating. Record exact version numbers, publication dates, and verified source URLs.
2. **Write the dated report:** Create a dated slugged Markdown report under `docs/research/` containing scope, date, target versions, key questions answered, verified findings with inline citations, a concise tradeoff matrix against this repository's constraints, a concrete recommendation with verification criteria, and a complete Sources section with verified URLs.
3. **Update evergreen index:** Append a single dated summary row to `docs/research/README.md`. Retain `docs/research/` permanently across all milestones as evergreen project memory.
4. **Mirror 1:1 to Google Drive:** Confirm `(Get-Process rclone -ErrorAction SilentlyContinue).Count -eq 0`, run additive `rclone copy` with `--drive-pacer-min-sleep 100ms --tpslimit=8 --drive-stop-on-upload-limit` to the locked project's Drive `docs/research/` mirror, verify parity with `rclone check --one-way --size-only` (`0` differences), and confirm post-flight `rclone` process count equals `0`.
5. **Commit atomically:** Stage the new report and `docs/research/README.md` by explicit paths via `git add`, create one atomic research commit, and verify clean working-tree state via `git status --short`.

Open your reply with `Verified against:` listing created file paths, source URLs, rclone exit code, and short HEAD SHA, then return a concise executive summary, key citations, and Drive parity status.

Done when: the dated research report and `docs/research/README.md` are committed atomically with clean `git status --short`, mirrored 1:1 to Drive with `rclone check` exit `0`, and summarized under `Verified against:`.
```

---

## drive-sync — GSD-Aligned Google Drive Mirror & Parity Check

**When to use:** Mirroring `.planning/`, evergreen `docs/research/`, and run `results/` to the canonical Google Drive project tree in single-flight additive mode (edit only Line 2 `Scope:` to `all`, `planning`, `research`, or `results`).

```text
@drive-research-sync
Scope: [all | planning | research | results]

Assume the active locked project and align every destination path under its Google Drive mirror with `Drive _AI/gdrive-project-schema.md` for the Line-2 scope.

Single-Flight Additive Procedure (Windows PowerShell 5.1):
1. **Pre-flight single-flight gate:** Check `(Get-Process rclone -ErrorAction SilentlyContinue).Count`. Proceed solely when count equals `0`.
2. **Additive copy with Drive pacing flags:** Run `rclone copy` using `--drive-pacer-min-sleep 100ms --tpslimit=8 --drive-stop-on-upload-limit`, excluding `.env`, `.env.*`, `*.key`, `*.pem`, `node_modules/**`, and `.cache/**`. Keep every transfer strictly additive (`rclone copy` only) so existing Drive history remains intact:
   - Mirror `.planning/` to the project's Drive `planning/` folder when scope includes `planning` or `all`.
   - Mirror `docs/research/` to the project's Drive `docs/research/` folder (evergreen, permanently retained) when scope includes `research` or `all`.
   - For any run bundle copied into a Drive `results/` run folder when scope includes `results` or `all`, copy all payload artifacts first, then write and copy `_COMPLETE.json` LAST as the atomic readiness marker.
3. **Update project card:** Refresh the project's Drive `INDEX.md` with current branch, short HEAD SHA, active milestone, and UTC sync timestamp.
4. **One-way parity check:** Run `rclone check --one-way --size-only` for every copied local-to-Drive tree pair and confirm exit code `0` (`0` differences).
5. **Post-flight single-flight gate:** Confirm `(Get-Process rclone -ErrorAction SilentlyContinue).Count -eq 0`.

Open your reply with `Verified against:` listing remote paths, rclone exit codes, and short HEAD SHA, then report copied directories, file counts, parity check exit codes, and `_COMPLETE.json` status.

Done when: all requested trees match `Drive _AI/gdrive-project-schema.md`, `rclone check --one-way --size-only` exits `0` for every tree, `_COMPLETE.json` is confirmed last for any `results/` upload, post-flight `rclone` count equals `0`, and results are reported under `Verified against:`.
```

---

## visual-audit — Screenshot-First Visual & UI Audit

**When to use:** Running a Gemini Web screenshot-first three-way disagreement visual audit (edit only Line 2 `Surface:`) with optional 3-run majority-rule black-box UX video review to emit raw findings and 100%-mapped root-cause fix proposals with binary pass/fail oracles.

```text
@visual-ui-audit @gsd-t3-cockpit
Surface: [PHASE_OR_SURFACE]

Assume the active locked project and audit the Line-2 surface, storing tracked reports in a dated scoped folder under `.planning/ui-reviews/` and keeping binary screenshots and UX video recordings untracked under `.cache/ui-reviews/` (plus optional Drive mirror under `results/ui-reviews/` with `_COMPLETE.json` copied last).

Three-Way Disagreement Audit Steps:
1. **Asked:** Read the active requirement set (live `.planning/REQUIREMENTS.md` when present, else the active milestone's archived requirements file), phase `UI-SPEC.md`, design-token contract, and approved prototype or generated visual references (prototype refs = content/layout truth; generated refs = visual-quality target).
2. **Observed:** Inspect fresh Playwright or live-runtime screenshots across required viewports plus `2x`-`4x` zoomed crops on dense controls, typography, status badges, spacing, and alignment, backed by targeted source-file checks covering tokens, CSS/Tailwind classes, and component state. For interactive workflows or animations, run the optional **3-Run Majority-Rule Black-Box UX Video Review**: inspect 3 fresh end-to-end user-flow recordings strictly as a first-time user alongside static screenshots and crops, requiring majority agreement (`>= 2/3` clean runs) before passing interactive UX. When operating over the 2-tool Web MCP bridge, ask the operator to paste or attach the fresh screenshots, crops, and recordings or keyframe strips in chat before judging visual compliance.
3. **Claimed:** Read the latest phase `SUMMARY.md`, `VERIFICATION.md`, and `UI-REVIEW.md` assertions, treating functional test passes and visual sign-off as distinct gates.
4. **Write `FINDINGS.md`:** Save every Asked vs Observed vs Claimed discrepancy to `FINDINGS.md` inside the dated `.planning/ui-reviews/` audit folder using sequential finding IDs, severity (`critical`, `major`, or `minor`), capture filename and crop region (plus run number and timestamp for video findings), source anchor, and verified root cause.
5. **Write 100%-mapped `FIX-PROPOSALS.md`:** Save `FIX-PROPOSALS.md` in the same audit folder with an exact 1:1 root-cause proposal for every finding ID, specifying target files, minimal design-system-compliant fix, and a **binary pass/fail oracle** measurable on re-capture.
6. **Verify binary hygiene, Git status & coverage:** Confirm 100% ID coverage between `FINDINGS.md` and `FIX-PROPOSALS.md`, then run `git status --short` to verify that `FINDINGS.md` and `FIX-PROPOSALS.md` are tracked cleanly while all PNG screenshots, crops, and video recordings remain untracked in `.cache/` or Drive `results/`.

Open your reply with `Verified against:` listing report paths, capture filenames, `git status --short`, and short HEAD SHA, then return a compact findings summary table and overall visual verdict (`PASS` or `GAPS_FOUND`).

Done when: `FINDINGS.md` and 100%-mapped `FIX-PROPOSALS.md` with binary pass/fail oracles are written under `.planning/ui-reviews/`, `git status --short` confirms zero tracked binary PNGs or video files, and the visual verdict is reported under `Verified against:`.
```
