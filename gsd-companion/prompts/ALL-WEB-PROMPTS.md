<!-- Generated deterministically by scripts/build-and-check.mjs -->
# All Gemini Web Supervisor Prompts

Web-chat-only copy-paste sheet (15 prompts) compiled from [`INDEX.md`](INDEX.md). Paste these into Gemini Web chat only (pure 1-click or edit Line 2 only); for T3 Code `/goal` threads, open [`ALL-T3-GOALS.md`](ALL-T3-GOALS.md).

Keep secrets, API keys, tokens, `.env` values, SSH private keys, and credential-bearing URLs redacted and excluded from output and commits.

## Quick Jump

- [`takeover` — Fresh Web Chat Takeover & Pointer Handoff](#takeover--fresh-web-chat-takeover--pointer-handoff)
- [`status-steer` — Interactive Status, Realistic ETAs & Safe Steer](#status-steer--interactive-status-realistic-etas--safe-steer)
- [`truth-ro` — Strict Read-Only Ground-Truth Inventory](#truth-ro--strict-read-only-ground-truth-inventory)
- [`discuss-ro` — Grounded Read-Only Discussion Until Approved](#discuss-ro--grounded-read-only-discussion-until-approved)
- [`dispatch-goal` — Dispatch a T3 Code GSD Goal from Web](#dispatch-goal--dispatch-a-t3-code-gsd-goal-from-web)
- [`unattended-launch` — Pre-Autonomous Sweep & Unattended Window Launch](#unattended-launch--pre-autonomous-sweep--unattended-window-launch)
- [`experiment-launch` — Launch Parallel Autonomous R&D & Experimentation Workstream](#experiment-launch--launch-parallel-autonomous-rd--experimentation-workstream)
- [`workstream-split` — Convert Flat Planned Phases to Separated Workstreams](#workstream-split--convert-flat-planned-phases-to-separated-workstreams)
- [`gsd-upgrade` — Upgrade @opengsd/gsd-core Runtime & Legacy Projects](#gsd-upgrade--upgrade-opengsdgsd-core-runtime--legacy-projects)
- [`debrief` — Return Debrief, Queue Cleanup & Read-Only Audit](#debrief--return-debrief-queue-cleanup--read-only-audit)
- [`fleet-rotate` — Rebalance T3 Fleet/GPUs & Rotate Aging Threads](#fleet-rotate--rebalance-t3-fleetgpus--rotate-aging-threads)
- [`thread-cleanup` — Audit, Settle & Archive Completed Threads + Prune Merged Worktrees](#thread-cleanup--audit-settle--archive-completed-threads--prune-merged-worktrees)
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
1. `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, and `git branch --merged`.
2. `.planning/STATE.md`, `.planning/ROADMAP.md`, `.planning/workstreams/`, recent `docs/research/README.md` entries, active `docs/reference/requirements/operator-words*.md` shards, and Drive parity for `docs/reference/requirements/` when `rclone` count is `0`.
3. Active requirement source: live `.planning/REQUIREMENTS.md` when present, else the active milestone's archived requirements file under `.planning/milestones/`.
4. `gsd-tools.cjs` (`validate health`, `validate consistency`, `audit-open`, `init manager`).
5. Active and completed T3 Code threads (full untruncated thread IDs), `t3_queue` contents, remote GPU/R&D saturation when active, and model entries from gitignored `.agents/local/models.json` (fallback: global `~/.agents/models.json`).

Open your reply with `Verified against:` listing checked paths, commands, full untruncated thread IDs, and short HEAD SHA, then report concisely:
- Branch, short HEAD SHA, working-tree cleanliness, active workstreams/worktrees, and operator-words Drive parity.
- Active milestone, current phase, requirement progress, GPU/R&D saturation, and any open gaps, typed deferrals, or `EXTERNAL` rows recording gate, reason, exact unblock command, and owner.
- Queue and thread-settling state, flagging stale `t3_queue` items, completed AI threads, or merged `W027` worktrees ready for `thread-cleanup`.
- Single recommended next action and Web prompt ID, plus matching T3 `/goal` template from `Drive _AI/Prompts/ALL-T3-GOALS.md` when dispatching.

Done when: live repo state, `.planning/STATE.md`, `git log --oneline -15`, operator-words Drive parity, GSD health, parallel workstream/thread-settling state, and one concrete next action are reported under `Verified against:`.
```

### B. Rotate Out of a Long Chat

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and its Google Drive mirror.
Verify current repo HEAD, `.planning/STATE.md`, and `git log --oneline -15` first.
Open your reply with `Verified against:` listing checked paths, commands, and short HEAD SHA, then emit a strict `<= 20`-line copy-paste starter prompt for a brand-new Gemini Web chat. Begin Line 1 of the emitted starter prompt with leading at-sign mentions for LocalPC, T3 Code, gsd-t3-cockpit, and drive-research-sync, and set Line 2 to `Project:` for the locked project.

Include only compact pointers inside the `<= 20`-line handoff block:
- Locked project name, resolved repo root path label, active branch, and short HEAD SHA.
- Active milestone, current phase, and exact active requirements and `operator-words*.md` shard paths.
- Exact `.planning/STATE.md`, `.planning/workstreams/`, and `docs/research/` paths for the fresh chat to inspect alongside `git log --oneline -15`.
- Active T3 Code threads (full untruncated IDs), worktrees, confirmed-clean `t3_queue`, and any completed threads pending `thread-cleanup`.
- Open operator decisions, typed deferrals, or `EXTERNAL` rows recording gate, reason, exact unblock command, and owner.
- Single next operational Web prompt ID to run after takeover (status-steer, debrief, dispatch-goal, unattended-launch, fleet-rotate, thread-cleanup, experiment-launch, workstream-split, gsd-upgrade, drive-sync, or visual-audit -- omit takeover itself).
Keep full logs and file contents on disk so the starter handoff stays compact and pointer-only.

Done when: a ready-to-paste `<= 20`-line pointer handoff starting on Line 1 with leading at-sign mentions for LocalPC, T3 Code, gsd-t3-cockpit, and drive-research-sync is emitted under `Verified against:`.
```

---

## status-steer — Interactive Status, Realistic ETAs & Safe Steer

**When to use:** Everyday 1-click check-in (paste as-is, optionally appending a brief steer note underneath) to inspect repo HEAD, GSD health, operator-words Drive parity, parallel workstream and GPU saturation, active and completed T3 threads, receive grounded ETAs, and execute safe reversible steers while holding irreversible actions for approval.

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and its Google Drive mirror; honor any operator steer note appended after this block.

Run 1-2 batched Windows PowerShell 5.1 calls via `run_command`, keeping diffs and raw logs summarized in `<= 20` lines via Thin-Coordinator isolation, to inspect:
1. Git & operator-words parity: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, active `docs/reference/requirements/operator-words*.md` shards, and Drive parity for `docs/reference/requirements/` when `rclone` count is `0`.
2. GSD health: `.planning/STATE.md`, `.planning/ROADMAP.md`, `.planning/workstreams/`, active requirements (live `.planning/REQUIREMENTS.md`, else archived milestone requirements), and `gsd-tools.cjs` (`validate consistency`, `validate health`, `audit-open`, `init manager`).
3. Parallel T3 fleet & models: active and completed T3 threads (full untruncated IDs), `t3_queue`, assigned worktrees/workstreams, and `.agents/local/models.json` (fallback `~/.agents/models.json`).
4. Remote GPU/SSH & R&D saturation when active: one batched `ssh` probe per host alias (`nvidia-smi` SM%, live compute PIDs, `/tmp/*gpu*.lock`, disk) and active `exp-` R&D workstreams.

Steering & Safety Rules:
- Execute safe reversible steers when intent is clear: settle completed AI threads promptly by full ID (or suggest `thread-cleanup` when completed threads or merged `W027` worktrees pile up), clear stale `t3_queue` items, keep every dispatched T3 `/goal` strictly under `4,000` chars (`<= 3,600` cap) with verbatim `modelSelection` using `Drive _AI/Prompts/ALL-T3-GOALS.md`, dispatch queued work onto `< 5%` SM idle GPUs or `exp-` R&D tracks, and emit an exact ledger on a tool-call cap. Because passive steers on busy T3 sessions can queue indefinitely in `t3_queue`, interrupt and force-send or launch a fresh file-disjoint T3 session in an isolated worktree when redirecting a busy/wedged thread instead of stacking queued steers.
- On any new operator directive in this turn, record it verbatim into the active `docs/reference/requirements/` shard (rolling to a new active part shard around `14 KB`; archiving solely on explicit operator command), commit atomically, and mirror single-flight to Drive in one compound command.
- Hold `git push`, default-branch merges, release tags, destructive deletes, and paid quota spend for approval.
- Apply the honest `EXTERNAL` guard (gate, reason, exact unblock command, owner; report `software-complete; release blocked on EXTERNAL rows` while open).

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, and full untruncated T3 thread IDs, then report:
- **Verified Bugs, Gaps & Unverified Items First:** Defects, `stale` verifications, operator-words Drive drift, idle GPUs, completed threads awaiting settlement, and queue/worktree issues before passes.
- **Live Status & Realistic ETAs:** Exact HEAD, milestone/phase, parallel workstreams, GPU/R&D saturation, and grounded ETA ranges.
- **Safe Steers Executed & Approval Holds:** Reversible actions taken plus holds (suggesting `thread-cleanup` when completed threads pile up).

Done when: exact HEAD, GSD health, operator-words Drive parity, workstream/GPU saturation, gaps-first report, ETAs, and steers/holds are reported under `Verified against:`.
```

---

## truth-ro — Strict Read-Only Ground-Truth Inventory

**When to use:** Pure 1-click read-only 5-section ground-truth inventory across bugs/gaps, `.planning/` + active `operator-words*.md` shards, T3 fleet/GPUs, docs/tests/Drive parity, and `EXTERNAL` gates while holding all edits, T3 launches, and Drive writes until approved.

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and its Google Drive mirror.
Keep this turn strictly read-only: hold all repository edits, T3 steers or thread launches, queue mutations, and Google Drive writes until explicit operator approval.

Run 1–2 batched Windows PowerShell 5.1 read-only calls via `run_command`, keeping bulk reads and raw logs summarized in `<= 20` lines via Thin-Coordinator isolation, to inspect:
1. Git & verification artifacts: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, and latest test/verification summaries on disk.
2. GSD & operator requirements: `.planning/STATE.md`, `.planning/ROADMAP.md`, active requirement source (live `.planning/REQUIREMENTS.md` when present, else the active milestone's archived requirements file), active `docs/reference/requirements/operator-words*.md` shards when present, and `gsd-tools.cjs` `validate consistency`, `validate health`, `audit-open`, and `init manager`.
3. T3 fleet, queues & remote GPUs: active T3 threads, `t3_queue` items, worktree state, and when active one batched `ssh` probe per configured host alias for `nvidia-smi`, disk space, and live workers.
4. Docs, research & read-only Drive parity: canonical docs, `docs/research/README.md`, and read-only `rclone check --one-way --size-only` solely when `(Get-Process rclone -ErrorAction SilentlyContinue).Count -eq 0`.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, and rclone/SSH exit codes, then deliver this exact 5-section ground-truth inventory:
1. **Verified Bugs, Regressions & Unwired Gaps:** Real runtime, wiring, test, or UI defects and unverified items first.
2. **`.planning/` & `operator-words*.md` Coverage:** Validated vs open vs drifted requirements, `stale` verifications, typed deferrals, and any unaddressed items across active `operator-words*.md` shards.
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

**When to use:** Launching any of the 7 T3 Code `/goal` templates (`goal-auto`, `goal-semi`, `goal-ask-first`, `goal-plan`, `goal-research-exp`, `goal-workstream-split`, `drift-close`) onto a dedicated `--ws` workstream and isolated T3 worktree (or clean root checkout for `goal-workstream-split`) from Gemini Web (edit only Line 2 `Goal:` and `Focus:`).

```text
@gsd-t3-cockpit
Goal: [goal-auto | goal-semi | goal-ask-first | goal-plan | goal-research-exp | goal-workstream-split | drift-close] | Focus: [SCOPE]

Assume the active locked project and its configured worktrees and GSD workstreams. Dispatch the Line-2 goal template from `Drive _AI/Prompts/ALL-T3-GOALS.md` scoped to the Line-2 focus onto a dedicated `--ws` workstream and isolated T3 worktree.

Pre-Flight Verification & Launch Steps:
1. **Verify live repo, GSD state & queue:** Run one batched Windows PowerShell 5.1 check via `run_command` covering `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `.planning/STATE.md`, `.planning/ROADMAP.md`, `.planning/workstreams/`, active requirements (live `.planning/REQUIREMENTS.md`, else archived milestone requirements), `gsd-tools.cjs` (`validate health`, `validate consistency`, `audit-open`, `init manager`), active T3 threads (full untruncated IDs), `t3_queue`, and `.agents/local/models.json` (fallback `~/.agents/models.json`).
2. **Prepare workstream isolation & clear stale queue items:** Pre-create the target `--ws` workstream on `main` if absent with a disjoint phase band and stream-local `config.json` (`workflow.use_worktrees: false`; `.planning/active-workstream` gitignored; root `.planning/` Coordinator-owned), fork one isolated T3 worktree pinned with `GSD_WORKSTREAM`, `GSD_SESSION_KEY`, and root `.agents/local/` pointer (or clean root checkout for `goal-workstream-split`), and clear stale `t3_queue` items.
3. **Select harness & explicit `modelSelection`:** Choose the harness (`opencode` for `goal-auto`, `goal-semi`, `goal-research-exp`; `antigravity` or `opencode` for `goal-ask-first`, `goal-plan`, `goal-workstream-split`, `drift-close`) and read verbatim `modelSelection` from `.agents/local/models.json` (fallback `~/.agents/models.json`).
4. **Assemble & dispatch the T3 `/goal` thread:** Load the Line-2 template from `Drive _AI/Prompts/ALL-T3-GOALS.md`, populate Line-2 parameters for `goal-ask-first`, `goal-plan`, `goal-research-exp`, or `goal-workstream-split`, keep Line 1 column-0 `/goal ` strictly under `4,000` characters (`<= 3,600` cap), and launch scoped strictly to its worktree and `--ws` stream (or clean root checkout for `goal-workstream-split`). When redirecting a busy or wedged T3 thread, interrupt and force-send or launch a fresh file-disjoint T3 session instead of stacking passive queued steers in `t3_queue`.
5. **Confirm launch health:** Verify the new thread reports `running` with the intended harness, verbatim `modelSelection`, pinned workstream env, and clean `t3_queue`.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, and full untruncated dispatched T3 thread ID, then report:
- Dispatched T3 thread ID, harness, exact `modelSelection`, template ID, worktree path, `--ws` workstream, and disjoint phase band.
- Active milestone, current phase, and verified pre-flight GSD health status.
- Any stale `t3_queue` entries cleared plus open blockers, typed deferrals, or `EXTERNAL` rows recording gate, reason, exact unblock command, and owner.

Done when: pre-flight `.planning/STATE.md`, `git log --oneline -15`, workstream isolation, and `t3_queue` cleanup pass, the T3 `/goal` thread is confirmed `running` with an explicit `modelSelection`, and launch details are reported under `Verified against:`.
```

---

## unattended-launch — Pre-Autonomous Sweep & Unattended Window Launch

**When to use:** Running a pre-flight sweep and launching a parallel multi-workstream unattended autonomous T3 Code fleet (edit only Line 2 `Window:`, `Mode:`, and `Focus:` -- choosing `plan-first` to pause for `go` or `direct` to launch immediately).

```text
@gsd-t3-cockpit @drive-research-sync
Window: [DURATION] | Mode: [plan-first | direct] | Focus: [SCOPE]

Assume the active locked project and Drive mirror. Apply Line-2 window, mode (`plan-first` holds launches/schedules until `go`; `direct` runs pre-flight and launches immediately), and focus using `Drive _AI/Prompts/ALL-T3-GOALS.md`.

Pre-Flight Sweep & Parallel Multi-Workstream Launch Steps:
1. **Clean root tree, settling & queues:** Run one batched Windows PowerShell 5.1 check via `run_command` verifying clean root `git status --short`, `git branch --show-current`, `git log --oneline -15`, `git worktree list`, T3 threads (full IDs), and `t3_queue`. Clear stale `t3_queue`, settle completed AI threads, and prune cleanly merged `W027` worktrees while keeping active worktrees intact.
2. **GSD health, GPU probes & headroom:** Verify `.planning/STATE.md`, `.planning/ROADMAP.md`, active requirements (live `.planning/REQUIREMENTS.md`, else archived milestone reqs), `gsd-tools.cjs` (`validate consistency`, `validate health`, `audit-open`, `init manager`), YAML `status:` on `VERIFICATION.md`, `npx @opengsd/gsd-core@latest --opencode --global` (or `/gsd-update`) parity, free disk/RAM, `rclone` count `0`, and one batched `ssh` probe per GPU host (`nvidia-smi` SM% + PIDs, `/tmp/*gpu*.lock`, `df -h /`). Keep LocalPC lightweight by offloading heavy builds/sweeps to VMs (fail over to an idle VM if primary is offline).
3. **Default parallel `/gsd-workstreams` & zero-idle saturation:** Split tracks via `/gsd-mvp-phase` and pre-create `/gsd-workstreams` on `main` before forking 1 isolated T3 worktree per stream (Coordinator on `main` + disjoint stream tracks + remote GPU track when `< 5%` SM is idle + concurrent `exp-` R&D track via `goal-research-exp` + fresh RO Verifiers). Gitignore `.planning/active-workstream`, assign disjoint phase bands, pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws`, keep root `.planning/` Coordinator-owned (`workflow.use_worktrees: false`; stream `config.json`), confine scratch to `.cache/`, and pass root `.agents/local/` pointers plus verbatim `modelSelection` from `.agents/local/models.json` (fallback `~/.agents/models.json`).
4. **Mode gate & dispatch:** In `plan-first` mode, present the fleet manifest and pause for `go`. In `direct` mode or after `go`, dispatch column-0 `/goal ` threads strictly `< 4,000` chars (`<= 3,600` cap) and confirm each reports `running`.
5. **Optional watchdog:** When requested, arm one root-bound watchdog with a `< 3,500`-char prompt pointing to disk state expiring at window end; hold `git push`, default-branch merges, tags, deletes, and paid spend for approval.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, disk/RAM/GPU/PID headroom, and full thread IDs, then report:
- Pre-flight verdicts (root tree, settled threads, `t3_queue`, GSD health, GPU/host headroom).
- Fleet table (full ID, harness, `modelSelection`, template, workstream/worktree, phase band, scope).
- Watchdog ID/expiry if requested, plus return step: run `debrief` on return to set recurring schedules `enabled: false` first.

Done when: pre-flight passes, workstreams exist on `main`, disjoint coding/GPU/R&D T3 `/goal` threads with explicit `modelSelection` are staged (`plan-first`) or `running` (`direct`), any watchdog stays `< 3,500` chars, and `debrief` return step is reported under `Verified against:`.
```

---

## experiment-launch — Launch Parallel Autonomous R&D & Experimentation Workstream

**When to use:** Spinning up an isolated parallel `exp-` GSD workstream and T3 worktree running the autonomous `goal-research-exp` R&D loop concurrently alongside main coding and GPU tracks (edit only Line 2 `Repo:`, `Slug:`, and `Hypothesis:`).

```text
@gsd-t3-cockpit @drive-research-sync
Repo: [REPO_ROOT] | Slug: [EXP_SLUG] | Hypothesis: [HYPOTHESIS_OR_GAP]

Assume the Line-2 repo root and its Google Drive mirror. Launch a dedicated parallel autonomous experimentation workstream for the Line-2 slug and hypothesis using `goal-research-exp` from `Drive _AI/Prompts/ALL-T3-GOALS.md`.

Parallel R&D Workstream Launch Steps:
1. **Pre-flight & main-branch workstream setup:** Run one batched Windows PowerShell 5.1 check via `run_command` on the Line-2 repo root to inspect `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `.planning/workstreams/`, `t3_queue`, gitignored `.agents/local/models.json` (fallback: global `~/.agents/models.json`), and live remote GPU headroom (`nvidia-smi` compute PIDs plus all `/tmp/*gpu*.lock` files) when GPU benchmarks apply. Pre-create the dedicated `exp-` workstream for the Line-2 slug on `main` if absent, assign a disjoint phase-number band, confirm `.planning/active-workstream` is gitignored, and write stream-local `config.json` under `.planning/workstreams/` (`workflow.use_worktrees: false`, `skip_discuss: true`, `research: true`, `verifier: true`, `code_review: true`, `planning.pr_strict: true`) while keeping root `.planning/` (`PROJECT.md`, `STATE.md`, `config.json`) Coordinator-owned.
2. **Fork isolated T3 worktree & pin environment:** Create one isolated T3 worktree on a dedicated `exp/` branch for the Line-2 slug, pin `GSD_WORKSTREAM` and `GSD_SESSION_KEY` to the `exp-` workstream name, pass space-form `--ws` on every GSD command, and pass explicit root-repo path pointers so the worktree reads gitignored `.agents/local/` (`models.json`, `checklist.md`, `ingest/`) cleanly.
3. **Dispatch `goal-research-exp` concurrently:** Clear stale `t3_queue` items, load `goal-research-exp` from `Drive _AI/Prompts/ALL-T3-GOALS.md`, populate its Line-2 workstream, hypothesis, and target metric, keep column-0 `/goal ` strictly under `4,000` characters (`<= 3,600` checked cap), pass verbatim `modelSelection` from `.agents/local/models.json`, and launch the T3 thread concurrently alongside main coding and GPU tracks.
4. **Confirm sandbox isolation & Drive parity:** Confirm the launched thread reports `running`, verify sandboxed experiments run strictly in repo `.cache/research-exp/` or remote GPU scratch (preserving root `.planning/spikes/`), confirm learnings land in evergreen `docs/research/`, and batch single-flight Drive sync whenever operator words or research update. Hold `git push`, merges to `main`, tags, deletes, and paid quota spend for approval.

Open your reply with `Verified against:` listing checked paths, short HEAD SHA, full untruncated thread ID, and worktree/workstream names, then report:
- Pre-created `exp-` workstream name, disjoint phase band, isolated `exp/` branch/worktree path, and stream-local `config.json` flags.
- Dispatched T3 thread ID, harness, verbatim `modelSelection`, target metric, and concurrent fleet/GPU saturation status.
- Sandbox scratch path (`.cache/research-exp/` or remote GPU scratch) and approval holds.

Done when: the `exp-` workstream is pre-created on `main`, the isolated T3 worktree is pinned with `GSD_WORKSTREAM`, `GSD_SESSION_KEY`, and root `.agents/local/` pointer, `goal-research-exp` is confirmed `running` under `4,000` characters, and full launch evidence is reported under `Verified against:`.
```

---

## workstream-split — Convert Flat Planned Phases to Separated Workstreams

**When to use:** Converting an already-planned flat `.planning/phases/` monolith into strictly file-disjoint separated `/gsd-workstreams` for immediate parallel T3 worktree fan-out (edit only Line 2 `Repo:` and `Mode:` -- choosing `plan-only` to inspect and propose a partition or `execute-split` to migrate, validate, and fan out).

```text
@gsd-t3-cockpit @drive-research-sync
Repo: [REPO_ROOT] | Mode: [plan-only | execute-split]

Inspect the Line-2 repo root and Drive mirror, applying Line-2 mode (`plan-only` proposes a file-disjoint partition holding mutations; `execute-split` dispatches `goal-workstream-split` from `Drive _AI/Prompts/ALL-T3-GOALS.md`, validates streams, fans out T3 worktrees, and syncs Drive).

Flat-to-Workstreams Conversion Steps:
1. **Pre-flight, 3-dimension overlap & worktrees:** Run one batched PowerShell 5.1 check via `run_command`: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `.planning/{ROADMAP,STATE}.md`, active reqs, `.planning/phases/NN-slug/*-PLAN.md`, T3 threads (full IDs), `t3_queue`, and `.agents/local/models.json` (fallback `~/.agents/models.json`). Run `/gsd-manager --analyze-deps` (3-dimension overlap: file, semantic API/schema, data flow) plus `/gsd-phase` CRUD (`--insert`/`--sibling`/`--remove`/`--edit`) or `/gsd-mvp-phase` SPIDR splitting if bundled phases overlap. Flag flat-branched worktrees to merge/settle first; use `/gsd-workspace --new` when separate multi-repo `.planning/` roots are needed.
2. **Partition design:** Propose `N` file-disjoint streams keeping completed baseline phases in origin stream (`none` is code-reserved; keep `milestones` reserved by convention), preserving globally unique `NN` numbers + in-flight `SUMMARY.md`/`VERIFICATION.md`/`*-RECEIPT.md` via `git mv` (leaving root `ui-reviews/`, `onboarding/`, `research-exp/` untouched; keeping root-only `hooks.context_*` in root `config.json`), with 1:1 phase + `REQUIREMENTS.md` ownership.
3. **Line-2 mode execution:**
   - `plan-only`: present `N`-stream partition table, 3-dimension disjointness proof, and flat worktrees needing settlement; pause for approval.
   - `execute-split` (clean default branch, flat worktrees settled): clear stale `t3_queue`, dispatch `goal-workstream-split` (`Drive _AI/Prompts/ALL-T3-GOALS.md`, verbatim `modelSelection`, column-0 `/goal ` `< 4,000` chars / `<= 3,600` cap) on root checkout -> verify `ambiguous_matches` = `0`, `state.validate --strict` reporting BOTH `valid === true` AND `scope === "complete"`, `validate.consistency`, `validate.health`, `workstream.progress` (`0` errors; `C001` advisory), outer `.planning/.gsd-allow-shrink` armed solely before `>60%` shrinks of `>= 40`-line `ROADMAP.md`/`STATE.md` and deleted if unconsumed (`0` `W019`), and `.planning/active-workstream` cleared -> confirm 1 root commit -> fan out `N` pinned T3 worktrees (`GSD_WORKSTREAM`, `GSD_SESSION_KEY`, `--ws`, root `.agents/local/` pointers) -> sync `planning/` + `operator-words*.md` single-flight to Drive (`rclone check --one-way --size-only` exit `0`). Hold `git push`, tags, deletes, paid spend for approval.

Open your reply with `Verified against:` listing checked paths, commands, short HEAD SHA, worktree status, and full T3 IDs, then report partition manifest, 3-dimension overlap & validation (`valid` + `scope`), dispatched `N`-way threads, and Drive parity.

Done when: flat phases partition into `N` file-disjoint streams preserving `NN` + 1:1 reqs, and either plan awaits approval (`plan-only`) or `goal-workstream-split` passes with `valid === true`, `scope === "complete"`, `0` `W019`, 1 root commit, `N` worktrees `running`, and Drive parity under `Verified against:`.
```

---

## gsd-upgrade — Upgrade @opengsd/gsd-core Runtime & Legacy Projects

**When to use:** Upgrading the global `@opengsd/gsd-core` runtime across OpenCode and Antigravity (`runtime-upgrade`) or migrating and repairing legacy/older-GSD projects (`project-upgrade`) with zero silent drift (edit only Line 2 `Repo:` and `Mode:`).

```text
@gsd-t3-cockpit @drive-research-sync
Repo: [REPO_ROOT] | Mode: [runtime-upgrade | project-upgrade]

Inspect the Line-2 repo root and global `@opengsd/gsd-core` installation, then apply the Line-2 mode cleanly (`runtime-upgrade` upgrades global OpenCode/Antigravity runtime installs and audits shadows/surface/patches; `project-upgrade` migrates legacy `.gsd/` or older `.planning/` layouts, repairs state/verification health, and routes flat monoliths to `workstream-split`).

Upgrade & Migration Steps:
1. **Batched pre-flight inspection:** Run one Windows PowerShell 5.1 check via `run_command` inspecting `gsd-tools runtime-identity`, `git branch --show-current`, `git status --short`, `git log --oneline -15`, `.planning/` vs `.gsd/` presence, `opencode --version`, Antigravity `~/.gemini/config/{skills,agents,hooks.json}`, and active T3 threads (full untruncated IDs). Hold `git push`, tags, deletes, and paid spend for approval; emit an exact mutation ledger if hitting a tool-call cap.
2. **Execute Line-2 mode:**
   - In `runtime-upgrade` mode: confirm `gsd-tools runtime-identity` reports `@opengsd/gsd-core` (flag stale `get-shit-done-cc` or `@gsd-build/sdk` global packages for explicit removal); run `/gsd-update` (`--sync`, `--reapply --interactive=exceptions`) or `npx @opengsd/gsd-core@latest --opencode --global` and `--antigravity --global` (covering OpenCode 2.x Migration 011 with `--no-prompts` and Antigravity `#3738` Migration 010 canonizing `~/.gemini/config/{skills,agents,hooks.json}` while retiring legacy `~/.gemini/antigravity/` `gsd-*` copies); run `restore-custom-files --apply` where backups exist; inspect `W028` install-shadow warnings; tune cold-start token footprint via `/gsd-surface` or `--profile`; apply `--relative-includes` or `--portable-hooks` where cross-environment config sharing applies.
   - In `project-upgrade` mode: migrate legacy GSD-2 `.gsd/` via `/gsd-import --from-gsd2` or brownfield docs via `/gsd-onboard` -> `/gsd-map-codebase` -> `/gsd-ingest-docs`; preview optional bracket phase IDs via `roadmap upgrade --convention bracket` (dry-run then `--apply` on clean tree); run `/gsd-health --repair --backfill` (`W018`/`W030`), `state validate --strict` verifying BOTH `valid === true` AND `scope === "complete"` plus `state sync --verify` then `state sync`; repair invalid `VERIFICATION.md` frontmatter `status:` to the closed set (`passed`, `gaps_found`, `human_needed`), routing `stale`/`human_needed` to `/gsd-verify-work` and `missing` to `/gsd-execute-phase`; run `check verify-failure-directions` to ensure every automated verify command has a `fails_when` statement; route flat `.planning/phases/` monoliths to `workstream-split`; commit explicit paths atomically and sync `planning/` single-flight to Drive (`rclone check --one-way --size-only` exit `0`).

Open your reply with `Verified against:` listing checked paths, commands, `runtime-identity` version, and short HEAD SHA, then report:
- Pre-flight & upgrade/migration actions completed (or held for approval).
- `W018`/`W028`/`W030`, `state validate --strict` (`valid` + `scope`), `verify-failure-directions`, and Drive parity verdicts.
- Next single prompt ID (`workstream-split`, `dispatch-goal`, `fleet-rotate`, or `debrief`).

Done when: `runtime-identity` and Line-2 upgrade or project-migration checks pass with `valid === true` and `scope === "complete"`, zero `W030` errors, clean `git status --short`, and verified summary under `Verified against:`.
```

---

## debrief — Return Debrief, Queue Cleanup & Read-Only Audit

**When to use:** Pure 1-click return debrief after an autonomous or unattended run to pause active recurring schedules first, inspect landed work, audit operator-words Drive parity and parallel workstream/GPU saturation, flag completed threads for `thread-cleanup`, clear stale `t3_queue` items, and audit GSD health before dispatching the next step.

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and its Google Drive mirror.
Keep repository source files and `.planning/` artifacts read-only during this debrief, and use Thin-Coordinator isolation so large diffs and raw logs stay summarized in `<= 20` lines.

Step 1 -- **Pause active recurring autonomous schedules first:** Inspect active recurring schedules, set every active autonomous watchdog or recurring schedule to `enabled: false`, and re-verify the schedule list to confirm zero autonomous watchdogs remain firing before auditing the repository.

Step 2 -- Run one batched Windows PowerShell 5.1 inspection via `run_command`:
1. Git & operator-words parity: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `git branch --merged`, active `docs/reference/requirements/operator-words*.md` shards, and read-only `rclone check --one-way --size-only` when `rclone` count is `0`.
2. GSD state & integrity: read `.planning/STATE.md` and `.planning/workstreams/`, check YAML `status:` frontmatter on new `VERIFICATION.md` files, and run `gsd-tools.cjs` (`validate consistency`, `validate health`, `audit-open`, `init manager`).
3. Active requirement source: read live `.planning/REQUIREMENTS.md` when present, else archived milestone requirements, cross-checked against latest phase `SUMMARY.md`, `VERIFICATION.md`, and `UI-REVIEW.md`.
4. T3 threads & `t3_queue`: list all active and completed/rotated threads using full untruncated IDs, clear stale `t3_queue` entries, and flag completed AI threads or merged `W027` worktrees ready for `thread-cleanup`.
5. Remote GPU/SSH & R&D saturation when active: one batched `ssh` probe per host alias (`nvidia-smi` SM%, live compute PIDs, `/tmp/*gpu*.lock`, disk) plus `exp-` R&D track status.

Open your reply with `Verified against:` listing schedule list, paths, commands, full untruncated thread IDs, and short HEAD SHA, then deliver:
- **Schedules Paused:** Recurring autonomous schedules switched to `enabled: false` and confirmed paused.
- **Landed:** Commits, verified phases, closed requirements, and evergreen `docs/research/` findings recomputed from disk.
- **In Progress / Blocked:** Blocker evidence, `stale`/`human_needed` verifications (`/gsd-verify-work` refresh) vs `missing` (`/gsd-execute-phase`), typed deferrals, and open `EXTERNAL` rows (`software-complete; release blocked on EXTERNAL rows` when applicable).
- **Queue, Settling, Worktree & Parity Hygiene:** Cleared `t3_queue` items, completed AI threads/merged `W027` worktrees ready for `thread-cleanup`, operator-words Drive parity, and GPU/R&D saturation.
- **Drift & Health Verdict:** Findings from `validate consistency`, `validate health`, `audit-open`, and `init manager`.
- **Next Single Step:** Exact Web prompt ID (`thread-cleanup`, `dispatch-goal`, `workstream-split`, `gsd-upgrade`, `experiment-launch`, `unattended-launch`, `drive-sync`, or `fleet-rotate`), matching T3 `/goal` from `Drive _AI/Prompts/ALL-T3-GOALS.md`, and `modelSelection` from `.agents/local/models.json`.

Done when: recurring autonomous schedules are paused (`enabled: false`), landed commits, `.planning/STATE.md`, cleaned `t3_queue`, operator-words Drive parity, `thread-cleanup` flags, honest `EXTERNAL` status, GSD verdicts, and one next step are reported under `Verified against:`.
```

---

## fleet-rotate — Rebalance T3 Fleet/GPUs & Rotate Aging Threads

**When to use:** Pure 1-click fleet audit across active T3 Code threads and remote GPU/SSH hosts to settle completed AI threads promptly, rotate aging threads with `< 3,500`-char successor prompts, clear stale `t3_queue` items, prune merged `W027` worktrees, and saturate idle GPUs and R&D workstreams.

```text
@gsd-t3-cockpit

Assume the active locked project and audit all active/completed T3 Code threads, workstreams, and configured remote GPU/SSH hosts. On a tool-call cap, emit an exact mutation ledger of every already-executed launch, settlement, queue drain, or worktree action.

Fleet Audit, Settling, Rotation & Rebalance Steps:
1. **Inspect fleet, GSD hygiene & queues:** Run one batched Windows PowerShell 5.1 check via `run_command`: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `git branch --merged`, `.agents/local/models.json` (fallback `~/.agents/models.json`), all T3 threads by full untruncated ID (`itemCount`, status, tier, workstream, `t3_queue`), YAML `status:` on `VERIFICATION.md`, and `npx @opengsd/gsd-core@latest --opencode --global` (or `/gsd-update`) parity after `model_overrides` edits.
2. **Inspect remote GPU/SSH hosts:** Run one batched `ssh` probe per host (`hostname`, `nvidia-smi` SM%/VRAM, compute PIDs `--query-compute-apps=pid,process_name,used_memory`, all `/tmp/*gpu*.lock` files across projects, `df -h /`). Keep LocalPC lightweight; fail over and bootstrap missing tools on an available idle VM when a primary host is offline rather than stalling multi-hour sweeps.
3. **Harvest & settle completed AI threads:** Extract landed SHAs, artifacts, gaps, and `EXTERNAL` rows into `<= 20`-line summaries reconciled against `.planning/STATE.md` and `git status --short`. Soft-settle and archive verified completed/retired AI threads by full ID (preserving operator threads; holding permanent delete for operator UI), drain stale `t3_queue`, and prune solely cleanly merged `W027` worktrees.
4. **Rotate aging/wedged threads (`freshSession != itemCount`):** Interrupt and force-send or launch a fresh file-disjoint T3 session when redirecting a busy/wedged thread instead of stacking passive steers in `t3_queue`, keeping dispatched `/goal` `< 4,000` chars (`<= 3,600` cap) and rotated prompts `< 3,500` chars pointing to disk state. Spawn each successor first with verbatim `modelSelection`, pinned `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + root `.agents/local/` pointer, and `.planning/STATE.md` + `git log --oneline -15` pointers; confirm `running` before settling predecessor.
5. **Hysteresis & zero-idle rebalance:** Clear orphaned `/tmp/*gpu*.lock` solely after confirming zero live compute PIDs across all projects, apply Provider-Blip Hysteresis (`orchestrator_capabilities` + `1` retry before `bulk` -> `high-reasoning`), and dispatch queued work or `exp-` R&D onto `< 5%` SM idle GPUs while holding `git push`, default-branch merges, tags, deletes, and paid spend for approval.

Open your reply with `Verified against:` listing short HEAD SHA, full thread IDs, SSH aliases, and UTC time, then report:
- **T3 Thread Table:** Full ID, status, `itemCount`, tier, workstream, action (`kept`, `harvested`, `rotated` + successor ID, `settled`), plus mutation ledger on cap.
- **Remote GPU/SSH Table:** Host, SM%/VRAM, live PIDs, locks, disk free, and zero-idle/failover action.
- **Queue, Worktree & Drift Summary:** Drained `t3_queue`, pruned merged `W027` worktrees, `VERIFICATION.md`/config parity, and `EXTERNAL` rows.

Done when: fleet and GPUs are audited, completed AI threads are settled by full ID, rotated successors run (`< 3,500` chars) before settlement, stale `t3_queue` and merged `W027` worktrees are cleared, idle GPUs rebalanced, and state reported under `Verified against:`.
```

---

## thread-cleanup — Audit, Settle & Archive Completed Threads + Prune Merged Worktrees

**When to use:** Auditing completed, done, rotated, or retired AI-owned T3 Code threads for unlogged directives or findings, settling and archiving safe candidates via T3 MCP, draining `t3_queue`, and pruning cleanly merged stale `W027` worktrees (edit only Line 2 `Repo:` and `Mode:`).

```text
@gsd-t3-cockpit @drive-research-sync
Repo: [REPO_ROOT] | Mode: [ro-audit | settle-and-archive]

Inspect the Line-2 repo root and Drive mirror, applying the Line-2 mode (`ro-audit` prints the classification table while holding mutations; `settle-and-archive` extracts missed durable items, soft-settles/archives safe AI threads via T3 MCP, drains `t3_queue`, and prunes merged worktrees).

Thread Cleanup & Worktree Hygiene Steps:
1. **Inventory completed/rotated AI threads:** Call `t3_thread_list(projectId, settled=true, includeSubagents=true)` beside active threads using full untruncated IDs, and run one batched Windows PowerShell 5.1 check via `run_command` covering `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `git branch --merged`, and `t3_queue`. Isolate AI-owned completed, rotated, and retired threads while keeping operator-owned and active threads untouched.
2. **Audit each candidate before settling:** Inspect every candidate thread and worktree branch for unlogged operator directives, decisions, verified dead ends, unmerged commits, or open `EXTERNAL` rows. Classify each strictly as `Keep`, `Extract-First`, or `Safe-to-Settle-and-Archive`.
3. **Execute Line-2 mode safely (soft MCP settle/archive vs permanent UI delete):**
   - In `ro-audit` mode, hold every settlement, archive, queue mutation, and worktree removal for approval.
   - In `settle-and-archive` mode: extract missed operator directives verbatim into active `docs/reference/requirements/operator-words*.md` (rolling active shards around `14 KB`; archiving into `operator-words-archive/` strictly on explicit operator command) and missed findings into evergreen `docs/research/`, batching explicit-path commit + single-flight additive `rclone copy` + `rclone check --one-way --size-only` into one compound PowerShell 5.1 command; verify clean merged target branches; drain completed/stale `t3_queue`; apply reversible soft `t3_thread_organize(action="settle")` on un-settled finished AI threads and soft `t3_thread_organize(action="archive")` on verified settled AI threads by full ID (holding permanent thread deletion strictly for explicit operator UI approval); prune solely cleanly merged `W027` worktrees (`git worktree remove` + `git worktree prune`) preserving active worktrees and holding unmerged branches/remote deletes for approval. On a tool-call cap, emit an exact mutation ledger of every executed settlement, archive, queue drain, commit, and sync.

Open your reply with `Verified against:` listing checked paths, full thread IDs, rclone exit code when synced, and short HEAD SHA, then report:
- **Candidate Table:** Full ID, status, branch/worktree, merge state, verdict (`Keep`/`Extract-First`/`Safe-to-Settle-and-Archive`), action taken, and mutation ledger on cap.
- **Extracted Items & Drive Parity:** Directives/research committed and mirrored single-flight.
- **Queue, Worktree & Permanent-Delete Boundary:** Drained `t3_queue`, pruned merged `W027` worktrees, preserved active/operator threads, and permanent-delete candidates held for operator UI.

Done when: every candidate AI thread is classified by full ID, Line-2 actions (table or extraction, Drive sync, `t3_queue` drain, soft `settle`/`archive` via `t3_thread_organize`, merged `W027` pruning) complete with operator threads, active worktrees, and permanent deletes preserved under `Verified against:`.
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

**When to use:** Mirroring `.planning/`, multi-part active `docs/reference/requirements/` (`operator-words*.md`), evergreen `docs/research/`, and run `results/` to the canonical Google Drive project tree in single-flight additive mode (edit only Line 2 `Scope:` to `all`, `planning`, `research`, `requirements`, or `results`).

```text
@drive-research-sync
Scope: [all | planning | research | requirements | results]

Assume the active locked project and align every destination path under its Google Drive mirror with `Drive _AI/gdrive-project-schema.md` for the Line-2 scope, batching transfer and parity steps into minimal compound Windows PowerShell 5.1 commands to preserve Web tool-call budget.

Single-Flight Additive Procedure (Windows PowerShell 5.1):
1. **Pre-flight single-flight gate:** Check `(Get-Process rclone -ErrorAction SilentlyContinue).Count`. Proceed solely when count equals `0`.
2. **Additive copy with Drive pacing flags:** Run `rclone copy` using `--drive-pacer-min-sleep 100ms --tpslimit=8 --drive-stop-on-upload-limit`, excluding `.env`, `.env.*`, `*.key`, `*.pem`, `node_modules/**`, and `.cache/**`. Keep every transfer strictly additive (`rclone copy` only) so existing Drive history remains intact:
   - Mirror `.planning/` to the project's Drive `planning/` folder when scope includes `planning` or `all`.
   - Mirror `docs/reference/requirements/` (multi-part active `operator-words*.md` shards rolled around `14 KB` plus operator-explicit-only `operator-words-archive/`) to the project's Drive `docs/reference/requirements/` folder when scope includes `requirements` or `all`.
   - Mirror `docs/research/` to the project's Drive `docs/research/` folder (evergreen, permanently retained) when scope includes `research` or `all`.
   - For any run bundle copied into a Drive `results/` run folder when scope includes `results` or `all`, copy all payload artifacts first, then write and copy `_COMPLETE.json` LAST as the atomic readiness marker.
3. **Update project card:** Refresh the project's Drive `INDEX.md` with current branch, short HEAD SHA, active milestone, and UTC sync timestamp.
4. **One-way parity check:** Run `rclone check --one-way --size-only` for every copied local-to-Drive tree pair in the same compound call and confirm exit code `0` (`0` differences).
5. **Post-flight single-flight gate:** Confirm `(Get-Process rclone -ErrorAction SilentlyContinue).Count -eq 0`.

Open your reply with `Verified against:` listing remote paths, rclone exit codes, and short HEAD SHA, then report copied directories, file counts, parity check exit codes, and `_COMPLETE.json` status.

Done when: all requested trees (including `docs/reference/requirements/` when in scope) match `Drive _AI/gdrive-project-schema.md`, `rclone check --one-way --size-only` exits `0` for every tree, `_COMPLETE.json` is confirmed last for any `results/` upload, post-flight `rclone` count equals `0`, and results are reported under `Verified against:`.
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
