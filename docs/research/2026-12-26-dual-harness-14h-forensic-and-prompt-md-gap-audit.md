# Forensic Audit Report: Dual-Harness Supervision Transcripts, `prompt.md` Gap Analysis & Past-14-Hour T3 Sessions

- **Audit Date (UTC):** `2026-12-26T07:45Z`
- **Target 14-Hour Window (UTC):** `2026-12-25T17:25:00Z` -> `2026-12-26T07:35:00Z`
- **Mode & Isolation:** Strictly **READ-ONLY** across all git-tracked files (`agent-overwatch`, `Project A`, `Project B`, `Project C`), all active T3 Code threads, and cloud storage. Zero steers, zero interrupts, zero settles, zero commits, zero `rclone` writes.
- **Privacy & Scope Note:** Zero secrets, tokens, raw IPs, SSH keys, personal names, hostnames, private model slugs, or raw T3 UUIDs appear in this archival report; live project names, branches, and thread identifiers are anonymized (`Project A`, `Project B`, `Project C`).

---

## Executive Snapshot

| Metric | `Project A` (`ProjA`) | `Project B` (`ProjB`) | `Project C` (`ProjC`) | Combined |
| --- | ---: | ---: | ---: | ---: |
| T3 threads active (`updatedAt >= 2026-12-25T17:25Z`) | **189** | **178** | **3** | **370** |
| T3 threads created strictly inside `17:25Z..07:35Z` | **180** | **163** | **3** | **346** |
| Pre-existing threads active in 14h | **9** | **15** | **0** | **24** |
| Threads breaching `>= 800` items in 14h (`warn / drain / hard-cap`) | **7** (`4 / 2 / 1`) | **15** (`6 / 7 / 2`) | **2** (`0 / 2 / 0`) | **24** (`10 / 11 / 3`) |
| Max `itemCount` in 14h window | **2,264** (`freshSession: true` sup) | **1,594** (`freshSession: true` sup) | **982** (GPU-host-1 worker) | **2,264** |
| `goal-prompt.mjs` verbatim usage (sampled `n=39`) | **0 / 21** (`1` partial mimic) | **0 / 15** (`6` template-derived w/ edits) | **0 / 3** (script absent) | **0 / 39** (`7` derived = `17.9%`) |
| Git commits in 14h (`HEAD`, merge-titled) | **156** (`48` merge) | **307** (`65` merge) | **0** on `main` (`2` unmerged branch) | **463** (`113` merge) |
| Active worktrees (incl. root) / unmerged feature branches | **8** (`7` `feat/*`) | **7** (`6` `feat/*`) | **5** (`2` stale `31–32` behind + `1` ahead) | **20** |
| Transcript `User Prompt:` turns (`Session A` + `Session B`) | **102** (`34` `Always allow`) | **133** (`76` `Always allow`) | N/A | **235** (`110` clicks = **`46.8%`**) |
| Substantive operator turns (`100%` read, `0` parse diff) | **59** (`33` in-14h + `2` boundary) | **48** (`27` in-14h) | N/A | **107** (`60` definite in-14h) |
| `.cache/briefs/` file sprawl | **778 files** (`5.23 MB`) | **831 files** (`4.60 MB`) | **56 files** (`0.31 MB`) | **1,665 files** (`10.14 MB`) |

---

## 1. Past-14-Hour T3 Session Telemetry & Failure Forensic (`2026-12-25T17:25Z` -> `2026-12-26T07:35Z`)

### 1.1 Pagination Integrity & Exact Project Totals

All `t3_thread_list(projectId, includeSubagents=true, limit=100)` pages were fetched with overlapping cursors and verified contiguous with zero gaps:
- **`Project A` (`<project-a-id>`, total `376`):** `259` unique threads fetched covering `2026-12-26T07:39:59Z` back to `2026-12-25T12:45:15Z` (`4h40m` safety buffer before `17:25Z`).
- **`Project B` (`<project-b-id>`, total `409`):** `247` unique threads fetched covering `2026-12-26T07:39:59Z` back to `2026-12-25T11:17:52Z` (`6h07m` safety buffer before `17:25Z`).
- **`Project C` (`<project-c-id>`, total `32`):** All `32 / 32` threads fetched (`nextCursor: null`).

*(Note on `07:35Z` live tick: `9` live `ProjA` threads, `9` live `ProjB` threads, and `1` waiting `ProjC` thread updated between `07:35Z` and `07:39:59Z` while paging; all `19` were created before `07:35Z` and are included in the active counts below.)*

| Project | Active (`upd>=17:25Z`) | Created (`17:25Z..07:35Z`) | Completed | Running | Waiting | Idle | Interrupted | Cancelled | Failed | Settled | Unsettled | Top-Level / Subagent | Item Sum (Avg) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **`ProjA`** | **189** | **180** (`162` comp, `10` run, `8` idle) | **171** | **10** | 0 | **8** | 0 | 0 | 0 | **179** | **10** | `127 / 62` | `50,371` (`266.5`) |
| **`ProjB`** | **178** | **163** (`144` comp, `9` run, `5` int, `1` can, `4` idle) | **159** | **9** | 0 | **4** | **5** | **1** | 0 | **166** | **12** | `73 / 105` | `46,036` (`258.6`) |
| **`ProjC`** | **3** | **3** (`2` comp, `1` wait) | **2** | 0 | **1** | 0 | 0 | 0 | 0 | **1** | **2** | `3 / 0` | `2,460` (`820.0`) |
| **TOTAL** | **370** | **346** | **332** | **19** | **1** | **12** | **5** | **1** | **0** | **346** | **24** | `203 / 167` | **`98,867`** (`267.2`) |

**Model-Tier Split (`updatedAt >= 17:25Z`):**
- **`ProjA` (`189`):** `high-reasoning-a` (`123`), `bulk-tier` (`56`), `high-reasoning-b` (`5`), `high-reasoning-a-max` (`5`). *(Heavy high-reasoning footprint before the 5-slot cap directive and `07:03Z` switch to `high-reasoning-b`.)*
- **`ProjB` (`178`):** `high-reasoning-a` (`94`), `bulk-tier` (`78`), `high-reasoning-a-max` (`4`), `high-reasoning-b` (`2`). *(Better bulk-tier spread after the 2-slot cap directive and `high-reasoning-b` switch.)*
- **`ProjC` (`3`):** `high-reasoning-a` (`2`), `high-reasoning-b` (`1`).

**Role Breakdown (`updatedAt >= 17:25Z`):**
- **`ProjA` (`189`):** `critic/reviewer` `110`, `worker/other` `55`, `coordinator/lead` `10`, `gpu-host-worker` `8`, `visual-auditor` `5`, `supervisor` `1`.
- **`ProjB` (`178`):** `worker/other` `76`, `critic/reviewer` `72`, `content-pipeline` `10`, `gpu-host-worker` `9`, `coordinator/lead` `6`, `supervisor` `3`, `visual-auditor` `2`.
- **`ProjC` (`3`):** `gpu-host-worker` `2`, `worker/other` `1`.

**Interrupted / Cancelled Threads in 14h (`ProjB` only; `6` total, all settled):**
1. `<thread-b-pipe-a-r3>` (`627` items, `interrupted`, `00:56Z -> 03:12Z`) -- Continuous Pipeline A r3
2. `<thread-b-va-rejected>` (`605` items, `interrupted`, `22:12Z -> 02:47Z`) -- Rejected rubber-stamping Visual Auditor
3. `<thread-b-pipe-c-r2>` (`975` items, `interrupted`, `21:10Z -> 02:27Z`) -- Continuous Pipeline C r2
4. `<thread-b-pipe-a-r1>` (`874` items, `interrupted`, `18:13Z -> 21:14Z`) -- Continuous Pipeline A r1
5. `<thread-b-pipe-c-r1>` (`921` items, `cancelled`, `18:36Z -> 21:10Z`) -- Continuous Pipeline C r1
6. `<thread-b-rbac-gpu>` (`461` items, `interrupted`, `18:37Z -> 20:42Z`) -- Fix RBAC Handover & Remote GPU Gallery

**Active Scheduled Tasks Snapshot (`list_scheduled_tasks`):**
- **`ProjA` (`11` tasks, `0` enabled):** Sole 14h task `<scheduled-task-a-6h>` (`everyMs: 1200000`, `freshSession: true`, `sendMode: "queue"`, bound to `<thread-a-sup>`, `enabled: false`, **`lastRunStatus: "failed"`** due to cancelled stale wakeup `ordinal:27` at `06:11:05Z`).
- **`ProjB` (`13` tasks, `1` enabled):** Live task `<scheduled-task-b-live>` (`everyMs: 1200000`, `freshSession: true`, `sendMode: "queue"`, bound to `<thread-b-sup-r3>`, `enabled: true`, `nextRunAt: 2026-12-26T07:56:44.378Z`, `lastRunStatus: "running"`, `lastRunQueued: true`). All 12 prior tasks (incl. Pipelines A/B/C and old supervisor) are `enabled: false` (`7` ended `lastRunStatus: "failed"`).
- **`ProjC` (`1` task, `0` enabled):** `<scheduled-task-c>` (`enabled: false`, `lastRunStatus: "succeeded"`).

*(Note: Zero `waitingForInput` or `blockedOnThreadWait` threads at snapshot time. One `ProjC` thread had `1` awaited SSH background pytest task.)*

---

### 1.2 Complete List of Threads Breaching `warn >= 800` / `drain >= 900` / `hard-cap >= 1,000` (24 in 14h)

#### `Project A` -- 7 Threads (`4` warn, `2` drain, `1` hard-cap)

| Tier | Items | Status | Settled | Model Tier | Run Ord | Created -> Updated (UTC) | Thread Ref | Role / Scope |
| --- | ---: | --- | --- | --- | ---: | --- | --- | --- |
| **HARD>=1000** | **2,264** | `completed` | `true` | `bulk-tier` | 26 (+27 can) | `12-25 22:11 -> 12-26 07:05` | `<thread-a-sup>` | Autonomous Six-Hour External Supervisor and Visual Gatekeeper |
| **DRAIN>=900** | **979** *(live -> 984)* | `running` | `false` | `bulk-tier` | 2 | `12-26 04:12 -> 12-26 07:41` | `<thread-a-ui-w2c>` | Console UI Wave 2C R2: Close Critic R1 & Visual Pixel Blockers |
| **DRAIN>=900** | **908** | `completed` | `true` | `bulk-tier` | 4 | `12-25 22:36 -> 12-26 01:33` | `<thread-a-ui-w2b>` | Console UI Wave 2B-2: Migrate Shell Assistance and GPU Drawer |
| WARN>=800 | **894** | `completed` | `true` | `bulk-tier` | 1 | `12-25 23:30 -> 12-26 02:33` | `<thread-a-cleanup>` | Cleanup W2: 4-Category Strict Skip Triage & Test Cleanup |
| WARN>=800 | **871** | `completed` | `true` | `bulk-tier` | 2 | `12-26 03:14 -> 12-26 06:08` | `<thread-a-ingest>` | Harden Camera, Stream, USB, and Multi-Camera Ingest |
| WARN>=800 | **836** | `completed` | `true` | `high-reasoning-a` | 18 | `12-26 03:05 -> 12-26 07:05` | `<thread-a-mc11>` | Project A -- Main Coordinator #11 |
| WARN>=800 | **808** | `completed` | `true` | `high-reasoning-a` | 6 | `12-25 22:30 -> 12-26 03:46` | `<thread-a-gpu3>` | GPU-Host-3 Dedicated: Close Real Locator Recall & Anomaly Gate |

#### `Project B` -- 15 Threads (`6` warn, `7` drain, `2` hard-cap)

| Tier | Items | Status | Settled | Model Tier | Run Ord | Created -> Updated (UTC) | Thread Ref | Role / Scope |
| --- | ---: | --- | --- | --- | ---: | --- | --- | --- |
| **HARD>=1000** | **1,594** | `completed` | `true` | `bulk-tier` | 8 | `12-26 02:16 -> 12-26 06:45` | `<thread-b-sup-r2>` | Project B Autonomous Visual Supervisor (6h Window, r2) |
| **HARD>=1000** | **1,037** | `completed` | `true` | `bulk-tier` | 10 | `12-25 21:20 -> 12-26 02:27` | `<thread-b-pipe-b-r2>` | Continuous 12-Hour Media Pipeline B (r2) |
| **DRAIN>=900** | **975** | `interrupted` | `true` | `bulk-tier` | 10 | `12-25 21:10 -> 12-26 02:27` | `<thread-b-pipe-c-r2>` | Continuous 12-Hour Media Pipeline C (r2) |
| **DRAIN>=900** | **933** | `completed` | `true` | `high-reasoning-a` | 23 | `12-25 17:05 -> 12-25 22:23` | `<thread-b-lead-r3>` | Root Integration Lead and Final Visual Closeout (r3) |
| **DRAIN>=900** | **927** | `completed` | `true` | `high-reasoning-a` | 1 (12 runs) | `12-25 22:22 -> 12-26 02:27` | `<thread-b-lead-r4>` | Root Integration Lead and Dual-Gated Closeout (r4) |
| **DRAIN>=900** | **921** | `completed` | `true` | `high-reasoning-a` | 31 | `12-26 03:17 -> 12-26 07:03` | `<thread-b-lead-r6>` | Root Integration Lead and Round 4 UI Closeout (r6) |
| **DRAIN>=900** | **921** | `cancelled` | `true` | `bulk-tier` | 3 | `12-25 18:36 -> 12-25 21:10` | `<thread-b-pipe-c-r1>` | Continuous 12-Hour Media Pipeline C |
| **DRAIN>=900** | **918** | `completed` | `true` | `high-reasoning-a` | 33 | `12-26 00:17 -> 12-26 03:58` | `<thread-b-lead-r5>` | Root Integration Lead and Dual-Gated Closeout (r5) |
| **DRAIN>=900** | **915** | `completed` | `true` | `bulk-tier` | 7 | `12-25 21:14 -> 12-26 02:27` | `<thread-b-pipe-a-r2>` | Continuous 12-Hour Media Pipeline A (r2) |
| WARN>=800 | **896** | `completed` | `true` | `high-reasoning-a` | 20 | `12-25 11:15 -> 12-25 18:13` | `<thread-b-hazards>` | Multi-Cam Rotation Successor & Post-Merge Gallery |
| WARN>=800 | **874** | `completed` | `true` | `bulk-tier` | 10 | `12-25 18:13 -> 12-25 21:20` | `<thread-b-pipe-b-r1>` | Continuous 12-Hour Media Pipeline B |
| WARN>=800 | **874** | `interrupted` | `true` | `bulk-tier` | 11 | `12-25 18:13 -> 12-25 21:14` | `<thread-b-pipe-a-r1>` | Continuous 12-Hour Media Pipeline A |
| WARN>=800 | **858** *(live -> 874)* | `running` | `false` | `bulk-tier` | 8 | `12-26 05:02 -> 12-26 07:41` | `<thread-b-sup-r3>` | Project B Continuous Autonomous Supervisor (r3) |
| WARN>=800 | **852** | `completed` | `true` | `bulk-tier` | 9 | `12-25 23:37 -> 12-26 02:27` | `<thread-b-pipe-c-r3>` | Continuous 12-Hour Media Pipeline C (r3) |
| WARN>=800 | **849** | `completed` | `true` | `high-reasoning-a` | 13 | `12-25 22:13 -> 12-26 02:27` | `<thread-b-sup-r1>` | Project B Autonomous Visual Supervisor (6h Window, r1) |

#### `Project C` -- 2 Threads in 14h (`0` warn, `2` drain, `0` hard-cap)

| Tier | Items | Status | Settled | Model Tier | Run Ord | Created -> Updated (UTC) | Thread Ref | Role / Scope |
| --- | ---: | --- | --- | --- | ---: | --- | --- | --- |
| **DRAIN>=900** | **982** | `completed` | **`false`** | `high-reasoning-a` | 13 | `12-25 17:49 -> 12-26 01:42` | `<thread-c-rigging>` | Fix 3D Rigging, Root Motion, Collision & Storyboards on GPU-Host-1 |
| **DRAIN>=900** | **915** | `completed` | `true` | `high-reasoning-a` | 20 | `12-25 20:42 -> 12-26 07:06` | `<thread-c-motion>` | Run Concurrent Motion Expansion & Live GUI Visual Audit on GPU-Host-1 |

*(Pre-14h context -- older fetched threads `>= 800`: `ProjA` `3` [`914`, `852`, `815`]; `ProjB` `3` [`1,103`, `1,073`, `962`]; `ProjC` `8` incl. **`4,269`**, **`2,008`**, **`1,606`**, **`1,178`** [sup], **`1,097`**, `1,053`, **`1,044`**, `939` -- `6` of those `8` older `ProjC` threads remain **`settled: false`**!)*

---

### 1.3 Forensic Proof: Why `freshSession: true` Supervisors Still Hit `2,264` and `1,594` Items

Direct `t3_thread_read` inspection of `<thread-a-sup>` (`2,264`), `<thread-b-sup-r2>` (`1,594`), and live `<thread-b-sup-r3>` (`858 -> 874`) proves **4 compounding mechanical bugs**:

1. **`freshSession: true` != T3 thread rotation.**
   In T3 Code, `schedule_task(bindToCurrentThread: true, freshSession: true, sendMode: "queue", everyMs: 1200000)` only resets the *provider session context* for each tick. Every scheduled wakeup run is still **appended to the exact same `boundThreadId`**, so T3's `itemCount` increases monotonically forever:
   - `ProjA` `<thread-a-sup>`: `27` runs (`ordinal:1..26` + cancelled `ordinal:27`), `position 0` -> `2,262` (`~84` items/wakeup x `27` = **`2,264`** items).
   - `ProjB` `<thread-b-sup-r2>`: `8` runs (`ordinal:1..8`), `position 0` -> `1,592` (`~199` items/wakeup x `8` = **`1,594`** items).
   - `ProjB` live `<thread-b-sup-r3>`: `8` runs (`ordinal:1..7` + queued `ordinal:8`), already **`874`** items in `2h39m` (`~109` items/wakeup) -- heading past `900` on its next wakeup.
2. **Post-retirement zombie delivery caused `+788` wasted items on `ProjB` `<thread-b-sup-r2>`.**
   When `ProjB` Supervisor `r2` launched `r3` at `05:02Z`, the handover prompt reported `r2` at **`806` items**. Yet `r2` kept receiving wakeups/relays, running `<remote-host-a>` probes, editing `state.json`, and ending turns with `"Ending this retired r2 turn."` until **`06:34Z`** (`ordinal:7` and `ordinal:8` required **two** `"Supervisor r2 RETIREMENT (FINAL)"` messages from `r3` to silence it). Result: `806` -> **`1,594` items** (`+788` post-retirement churn).
3. **Zero `--role supervisor` or `state.json` item-cap gate.**
   `goal-prompt.mjs` / `18B` / `rotation-and-cron.md` define rotation **only for `--role coordinator`**. Neither `ProjA` nor `ProjC` `state.json` even stores a top-level `supervisorItemCount` field, and `ProjB` `state.json` reported conflicting counts (`supervisorItemCount: 840` vs `supervisorRotationPrep.currentItemCount: 848` while live thread was `858 -> 874`).
4. **`sendMode: "queue"` leaves trailing stale wakeups.**
   On `ProjA` `<thread-a-sup>`, `ordinal:27` (`requestedAt: 05:32:42Z`) sat queued past the `06:10:02Z` auto-pause and had to be cancelled at `06:11:05Z`, flipping `lastRunStatus` to `"failed"`. On `ProjB` `<thread-b-sup-r3>`, `ordinal:8` (`07:36:47Z`) is already queued behind `ordinal:7` (`07:16:45Z`).

**Exact Fix:** Unbind supervisors from long-lived single threads -- either (a) let `schedule_task` spawn a **new thread per wakeup** (`bindToCurrentThread: false`, `autoSettle: true`, single-flight lock in `state.json`), OR (b) add `goal-prompt.mjs --role supervisor --rotated` + hard pre-wakeup rotation gate (`itemCount >= 700` -> pause old `scheduledTaskId`, create successor bound task, verify `enabled: true`, settle predecessor, drop relays in `check-supervisor-state.mjs`).

---

### 1.4 `goal-prompt.mjs` Usage vs Hand-Authored `/goal` Prompts (`n=39` Sampled Threads)

| Project & Role Group | Sampled | Verbatim `goal-prompt.mjs` | Template-Derived (Hand-Edited Overlays) | Hand-Authored Prose / Brief Pointer | Notes |
| --- | ---: | ---: | ---: | ---: | --- |
| **`ProjA`** Coordinators (`#6`–`#12`) | 7 | 0 | 0 | **7** | All start `/goal Take over cleanly as **Main Coordinator #N**...` (`#12` still referenced old slot label after tier switch!) |
| **`ProjA`** Visual Auditors (`#4`–`#8`) | 5 | 0 | **1** (`VA#8`) | **4** (`#4`–`#7`) | `VA#8` mimicked `Mode: Automated` / `Cold-Start Rotation` with hand-edited `Turn-1 Immediate Actions` |
| **`ProjA`** Supervisor (`<thread-a-sup>`) | 1 | 0 | 0 | **1** | Hand-authored bootstrap pointing to `.cache/briefs/t3-supervisor.md` |
| **`ProjA`** Workers / GPU-Host Workers | 8 | 0 | 0 | **8** | All point straight at `.cache/briefs/2026-12-26-*.md` |
| **`ProjB`** Coordinators (`r3`–`r7`) | 5 | 0 | **4** (`r4`–`r7`) | **1** (`r3`) | `r4`–`r7` start from `coordinator.md` then append custom `Rotation Handover` prose; `r6`–`r7` drifted from calling `goal-prompt.mjs --role worker` |
| **`ProjB`** Visual Auditors | 3 | 0 | **2** (`VA-r3`, `VA-hard`) | **1** (`VA-init`) | Hardened auditor customized `visual-auditor.md` + `hardened-visual-auditor.md` |
| **`ProjB`** Supervisors (`r1`–`r3`) | 3 | 0 | 0 | **3** | No `--role supervisor` exists |
| **`ProjB`** Workers / Media Pipeline | 4 | 0 | 0 | **4** | Two Round 5 lane workers **omitted column-0 `/goal ` altogether!** |
| **`ProjC`** All 14h threads (`100%`) | 3 | 0 | 0 | **3** | `goal-prompt.mjs` does not exist in `Project C` |
| **TOTAL** | **39** | **0 (0.0%)** | **7 (17.9%)** | **32 (82.1%)** | **Zero unmodified `goal-prompt.mjs` invocations observed.** |

---

### 1.5 Ping-Pong Rounds, Rubber-Stamped Visuals, Worktree Pileups, API-Hidden UI & Idle GPU Hosts

- **Critic / Delta Ping-Pong Rounds (`R1 -> R2 -> R3 -> R4+`):**
  - **`ProjA` (`111` critic-labeled threads):** `R1` `20` + `R1/unlabeled` `28` (`48` initial), **`R2/Delta/Recheck` `47`**, **`R3/Final` `15`**, **`R4` `1`** (`Core Inspection Shell R4`) -> **56.8%** of all critic threads (`63/111`) are rework rounds `R2+`! Across all 189 threads: `R2/Delta` `48`, `R3/Final` `17`, `R4` `1`.
  - **`ProjB` (`71` critic-labeled threads):** `R1` `30`, **`R2/Delta/Recheck` `27`**, **`R3/Final` `1`**, **`R4/Round4` `13`** (note: `Round 4` is the UI polish wave including its own re-check passes) -> `57.7%` (`41/71`) are `R2+`/re-check waves.
  - **`ProjC` (`0` critic threads):** Zero independent critics launched in 14h.
- **Rubber-Stamped Visual Passes Caught Later:**
  - **`ProjB` (`VA-r3` -> `VA-hard`):** The prior auditor passed **`104 / 104` PNGs** on Round 3, only blocking on a blank walkthrough video. Re-audit by the hardened auditor caught **catastrophic P0 defects**: `~60-70%` video occlusion from overlay label soup burying primary alert badges, toast-over-video collisions, `8x` ghosted playback boxes, raw internal/demo/model/standard leaks (`Closeout` IDs, demo preset names, ML detector/tracker names, `RFC 4180`, `ISO-8601`), and `70-75%` empty voids. Round 4 still failed **`50 / 106` PNGs + `walkthrough-1440x900.webm`** (`2 P0 + 10 P1`).
  - **`ProjA` (`VA#7` -> hardened `VA#7 §453` + `VA#8 §474`):** Before hardening, the last 25 non-fleet runs logged `19 PASS` vs `7 HOLD`; §438 gave `CLEAN PASS` despite a missing 36-tile zoom grid and metric regressions (`CD 0.628 -> 0.643 mm`, `Bloat>2 1.65% -> 1.98%`, `F1@2 98.15% -> 97.75%`, `genus 4 -> 6`), and §§440–441 echoed `manifest.json` metrics without fresh visual critique. Post-hardening, `VA#7 §453` immediately caught **`5 P0 + 5 P1`** on UI Wave 2C R1, and `VA#8 §474` caught **`5 P0 + 4 P1 + 3 P2`** on the GPU-host-3 branch, refuting the worker's own zero-contamination claim (caught human hand/skin sliver!), `10,752 MiB > 8,192 MiB` VRAM violation, broken 3D projection, calibration-target bleed FP, overlapping heatmap title text, and missing worker visual inspection.
- **Unmerged Worktree Pileups:**
  - **`ProjA` (`8` worktrees):** `main-a` + `7` unmerged `feat/*` branches -- `2` branches **`90` behind** (`1–2` ahead, `3–6` dirty), `3` branches `34–40` behind (`2` ahead, up to `6` dirty), `2` branches `9` behind (**`52` dirty** and `11` dirty).
  - **`ProjB` (`7` worktrees):** `main-b` (`19` dirty in root at `07:41Z`) + `6` `feat/*` worktrees (`4–5` behind; up to **`22` dirty**), plus `5` unmerged local historical branches & `70+` stale already-merged local branch refs.
  - **`ProjC` (`5` worktrees):** `main` + `2` stale branches (**`31–32` behind**) + `1` branch (`2` ahead, `5` dirty -- unmerged pilot fixes).
- **API-Hidden / Unwired UI Code:**
  - **`ProjA`:** Task status recorded **`54` live API routes unwired in `App.jsx`** (forcing reopening of a completed UI requirement, `31/76 -> 30/76 DONE`); `T99` also confirmed **`19 / 19` leaf console panels** with `in_App=False` and `6` mounted control-plane routes (alarms, licensing, enterprise health) with zero frontend callers.
  - **`ProjB`:** `T131` confirmed **`4` live C++ route families (`7` HTTP endpoints)** with zero callers in `dashboard/src/` (domain alert prompts, assessments, workflow policy, missing-items drawer), triggering a dedicated wiring lane.
- **Idle / Starved GPU-Host Windows:**
  - `gpu-host-1` (`22 GB` VRAM, `72` threads) sat **`0.0%` GPU / `0.2%` CPU for ~1.5h** after all 10 `Project C` threads stopped.
  - `ProjA` `gpu-host-1` & `gpu-host-2` hit `0% SM` repeatedly while a live GPU proof worker burned `8+ min` / **`93` items reading source files**, builds hardcoded `-j 8` on an **`80`-core** host, and `gpu-host-2` stalled GPU on single-threaded PNG saves across 344 4K rendered views.
  - `gpu-host-3` SSH outages (`rc=255`) lasted `~4h11m`+ (`01:55Z` onward; Jupyter up while `sshd` down earlier).

---

## 2. Transcript Forensic: Every Manual Operator Intervention & Repeated Gap

### 2.1 Parser Verification & Exact Turn Partition (`0` Discrepancy)

Both transcripts use single-column Markdown tables (`| User Prompt: |` / `|---|` / 1-line body). Raw literal `User Prompt:`, regex `(?im)user\s+prompt\s*:`, and header regex `(?m)^\|\s*User Prompt:\s*\|\s*$` all matched identically (**`102`** `ProjA` + **`133`** `ProjB` = **`235`**, **`0` discrepancy**). Six image-upload turns (`ProjA T23, T26, T41, T42, T43` and `ProjB T102`) had empty cells because the exporter merged the base64 preview + operator prompt into the assistant cell; all `6` were recovered verbatim and classified as substantive.

| Turn Partition Bucket | `Session A` (`ProjA`, `n=102`) | % | `Session B` (`ProjB`, `n=133`) | % | Combined (`n=235`) | % |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `Always allow` tool-approval clicks (`C08`) | **34** | `33.3%` | **76** | `57.1%` | **110** | **`46.8%`** |
| `Allow` / `Continue` / `Go` / `Ok` / empty / cron | 0 | `0.0%` | 0 | `0.0%` | 0 | `0.0%` |
| Bare `yes` / `do as you please` | **3** (`T50,61,101`) | `2.9%` | **3** (`T20,58,76`) | `2.3%` | **6** | `2.6%` |
| Pure status / ETA polling | **6** (`T27,32,33,59,66,89`) | `5.9%` | **6** (`T5,7,14,41,48,114`) | `4.5%` | **12** | `5.1%` |
| **Substantive operator turns (`100%` audited)** | **59** | `57.8%` | **48** | `36.1%` | **107** | **`45.5%`** |
| **SUM CHECK** | **102** | `100.0%` | **133** | `100.0%` | **235** | `100.0%` |

**In-14h Substantive Split** *(using assistant `Verified against:` timestamps)*:
- **`ProjA`:** Pre-14h `T1–T35` (`24` sub), Boundary `T36–T39` (`2` sub: `T36, T37`), **Definite in-14h `T40–T102` (`33` sub)**.
- **`ProjB`:** Pre-14h `T1–T40` (`21` sub), **Definite in-14h `T41–T133` (`27` sub)**.
- **Total definite in-14h:** **`60 / 107` (`56.1%`; `62` incl. boundary)**.

### 2.2 Complete Multi-Label Failure / Intervention Breakdown (`225` Tags Across `107` Substantive Turns + `110` Clicks)

| Code | Category | `ProjA` | `ProjB` | Total | Complete Turn Numbers (`ProjA` / `ProjB`) |
| --- | --- | ---: | ---: | ---: | --- |
| **`C08`** | Tool-approval click friction (`Always allow`, tracked separately) | **34** | **76** | **110** | `ProjA`: `6,14–15,18–22,38–39,47–49,69–75,77–81,91–99` / `ProjB`: `25–39,50–57,63–74,83–92,94–99,103–111,116–131` |
| **`C04`** | Missing/omitted reqs, `CHECKLIST`/`REQUIREMENTS`/docs drift, missing storyboards | **20** | **19** | **39** | `ProjA`: `1,2,7,29,35,36,41,43,44,45,46,57,60,62,63,65,67,82,83,90` / `ProjB`: `1,2,8,9,17,23,43,49,60,61,62,75,77,78,80,81,100,101,115` |
| **`C10`** | Thread bloat, rotation, `freshSession`, stuck lanes, `t3_queue`, ETA slippage | **14** | **15** | **29** | `ProjA`: `1,3,11,17,23,30,34,35,52,57,76,82,84,88` / `ProjB`: `1,3,6,11,18,21,24,40,44,45,46,93,100,102,113` |
| `C11D` | Ritual audit / truth inventory / cleanup / handoff / chat-rotation templates | **14** | **10** | **24** | `ProjA`: `1,2,17,29,34,40,46,51,52,57,60,76,90,102` / `ProjB`: `1,2,10,17,40,49,75,93,115,133` |
| `C11B` | Feature / architecture / stack / domain design steering | **10** | **11** | **21** | `ProjA`: `5,7,8,10,12,13,16,25,67,88` / `ProjB`: `8,9,13,15,16,24,44,59,61,62,81` |
| **`C01`** | Idle / starved / underused GPU hosts, local-PC protection | **11** | **9** | **20** | `ProjA`: `10,11,28,31,35,37,58,68,76,85,90` / `ProjB`: `19,21,42,43,47,75,82,93,115` |
| `C11A` | Drive sync / publishing / locating research & archives | **9** | **8** | **17** | `ProjA`: `7,8,24,37,44,64,68,90,102` / `ProjB`: `12,13,16,24,79,82,115,133` |
| `C11C` | Scope priority / parallel scaling / bulk-tier swarm / throughput | **9** | **7** | **16** | `ProjA`: `3,8,11,30,37,58,68,85,88` / `ProjB`: `3,18,24,45,46,82,112` |
| **`C03`** | Workers ignoring own visuals, fake/placeholder media, `21x` scale, broken renders | **6** | **7** | **13** | `ProjA`: `5,7,41,43,57,86` / `ProjB`: `11,22,23,60,61,75,102` |
| **`C09`** | Model-cap, bulk-tier load-spreading, tier-switch drift, arbitrary perf caps | **5** | **7** | **12** | `ProjA`: `4,68,76,85,100` / `ProjB`: `4,9,45,82,93,112,132` |
| **`C07`** | `AGENTS.md`/`CHECKLIST.md`/research-when-idle/web-search-first ignored | **6** | **4** | **10** | `ProjA`: `45,57,60,68,76,85` / `ProjB`: `22,82,93,112` |
| **`C02`** | Rubber-stamping / useless / missing visual auditor | **2** | **3** | **5** | `ProjA`: `85,87` / `ProjB`: `93,102,112` |
| `C09B` | Remote GPU host network/SSH outages (`<cloud-gpu-provider>` drops) | **5** | 0 | **5** | `ProjA`: `53,54,55,56,60` |
| `C11E` | Codebase bloat / cleanup / CSS pruning / folder naming | **5** | 0 | **5** | `ProjA`: `9,10,12,25,40` |
| **`C06`** | Unmerged branches / worktree pileups / merge-all directive | **3** | **1** | **4** | `ProjA`: `9,11,90` / `ProjB`: `115` |
| `C11F` | Positive visual sign-off / confirmation | **3** | 0 | **3** | `ProjA`: `23,26,42` |
| **`C05`** | API-hidden / unwired UI features | **1** | **1** | **2** | `ProjA`: `90` / `ProjB`: `115` |

### 2.3 Verbatim Operator Evidence & Verified Root-Cause Findings

- **`C08` Approval-Click Tax (`110` clicks, `46.8%` of all turns):** `38` surviving labeled cards (`12` `ProjA`, `26` `ProjB`) show `T3 Code :: t3 thread launch` (`12x`), `LocalPC :: write file` (`9x`), `LocalPC :: run command` (`8x`), `T3 Code :: Send to a T3 thread` (`2x`), plus `7` singletons. Clicking `"Always allow"` failed to suppress re-prompts in the web MCP UI, peaking at **16 consecutive clicks** for one operator turn (`ProjB T115 -> T116..T131`).
- **`C04` Omitted Requirements & Drift (`39` hits -- #1 substantive):**
  - `ProjA T45–T46`: *"you keep forgeting my requirments"* -> `43/49` recent prompts lacked structured spec files.
  - `ProjB T23`: *"Evere scenario and scenses should have a storyboard ... i dont see any"* -> `0` storyboards existed in the active version.
  - `ProjA T62–T63` / `ProjB T77–T78`: *"i feel like many things got ommited"* -> `ProjA` `CHECKLIST.md` missed `12` repeated directives; `ProjB` `CHECKLIST.md` shrank to `4,810 B` losing an earlier richer `7,874 B` file, and a dedicated audit caught **`13` omitted requirements** (`5` silently dropped in an earlier reset!) + `12` under-specified.
  - `ProjA T82–T83` / `ProjB T100–T101`: `STATUS.md`/`REQUIREMENTS.md` lagged `4+ hours` / `20+` merges behind HEAD (`ProjA 47/76 open`, `ProjB 75/80 open`).
  - `ProjA T1`: Live `docs/decisions/` was sitting in cloud Drive Trash (`2` trashed folders).
- **`C10` Bloat, `t3_queue` & Caps (`29` hits):**
  - `ProjA T23`: *"i noticed sessions having unsent/unsteer prompts"* -> **`29` stuck queue entries** (`MC#4`: `11`, `VA#3`: `18`) + blocked `plan -> default` handoff.
  - Verified assistant catches of cap breaches: `ProjB T2` Lead 2 (`1,017`), `ProjB T40` Root Lead (`959`), `ProjB T93` r3 (`870 -> 894`), `ProjB T131` r6 (`910`), `ProjA T100–T101` UI Wave 2C R2 (`897 -> 905`).
  - `ProjB T10`: `2/2` critics violated column-zero `/goal ` because of non-general `delegate_task` `role`.
- **`C01` Idle/Starved GPU Hosts (`20` hits):**
  - `ProjA T28/T31/T35/T37`: *"i am noticing that VMs not not being used?"* -> `gpu-host-1`/`gpu-host-2` `0% SM` (`93` source-read items, `-j 8` on `80`-core, single-thread PNG saves).
  - `ProjB T42–T43`: *"you are saying you kept the system idel delebrately?"* -> `gpu-host-1` sat `0.0%` GPU / `0.2%` CPU for **`~1.5h`**.
  - `ProjB T1`: Local workstation hit `cpuUsedPercent: 100%` from overlapping Ninja/MSVC + Docker builds.
- **`C02` Rubber-Stamping / Missing Auditor (`5` hits):**
  - `ProjA T87`: *"the current visual auditor is useless it just reading images and saying passed not nitpicking so harden the visual auditor"*.
  - `ProjB T102`: *"this is clearnly not good, cluttered and horrible, yet it passed so harden the visual auditor"*.
  - `ProjA T85` / `ProjB T93` / `ProjB T112`: *"i dont see it running which i asked earlier"*.
- **`C03` Workers Not Inspecting Own Visuals & Fake Media (`13` hits):**
  - `ProjA T86`: *"remote hosts are not seeing their results visually they are lazily ignoring it"* -> `3/3` GPU hosts harvested **`0` new PNGs** (`120m` stale, `300m` stale, and `0`).
  - `ProjA T41/T57`: Fake `640x360` placeholder frame generator (`4` active calls); 3D default assets scaled **`21x` oversized** (`2,000–2,400 mm` vs `93.8 mm` baseline).
  - `ProjA T43`: Geometry thickness regressed **`-36.5%`** (`2.500 -> 1.588 mm`).
  - `ProjB T22`: High foot-slip (`2.07–2.42 m/s`), `checked_samples = 0` on physics/attachment QA, zero corrective smoothing.
- **`C07` Research-When-Idle Ignored (`10` hits):**
  - `ProjA T85` / `ProjB T112`: *"like research and planning when not doing something, which i explicitly asked as well"* -> **`7/10` `ProjA` pending TODO folders had zero `plan.md` and zero `research.md`** (`8/10` lacked `research.md`).
- **`C09` Model Routing Drift (`12` hits):**
  - `ProjA T85`: `3` excess high-reasoning threads beyond the 5-slot cap. `ProjB T112`: `r5` omitted `modelSelection` on `delegate_task`, silently inheriting `high-reasoning-a` onto `3` subagents while Supervisor `r2` stayed on the high-reasoning tier. Both chats later switched to `high-reasoning-b` (`ProjA T100`, `ProjB T132`).
- **`C05` API-Hidden Features (`2` explicit hits: `ProjA T90`, `ProjB T115`) & `C06` Merge-All (`4` hits: `ProjA T9,11,90`, `ProjB T115`):** Exact verbatim twin prompts drove follow-up wiring audits and merge sweeps.

**Synchronized Twin Operator Sweeps (`10` mirrored directives across both chats):** `T4` (high-reasoning tier pin), `T62–65 / T77–80` (`CHECKLIST` omission audit), `T67–68 / T81–82` (online research + bulk-tier swarm), `T76 / T93` (6h handoff), `T82–83 / T100–101` (incomplete `REQUIREMENTS`), `T85 / T112` (auditor missing + research-when-idle + caps), `T87 / T102` (harden rubber-stamp auditor), `T90 / T115` (Drive sync + merge all + API-hidden UI + restart GPU hosts), `T100 / T132` (high-reasoning tier switch), `T102 / T133` (chat rotation).

### 2.4 Keyword Adoption Inside Transcripts (`USER` vs `ASST`, base64 stripped)

| Term | `ProjA` USER (turns) | `ProjA` ASST (turns) | `ProjB` USER (turns) | `ProjB` ASST (turns) | Signal |
| --- | ---: | ---: | ---: | ---: | --- |
| `goal-prompt.mjs` | `3 (3t)` | `3 (3t)` | `4 (3t)` | `7 (5t)` | Mentioned, **rarely executed** |
| `CHECKLIST.md` / `STATUS.md` | `11 (8t)` / `12 (11t)` | `38 (13t)` / `51 (20t)` | `9 (6t)` / `10 (8t)` | `35 (13t)` / `49 (23t)` | Heavily discussed, lagged on disk |
| `record-prompt.mjs` / `sync-todo.mjs` | `1 (1t)` / `5 (3t)` | `2 (2t)` / `23 (17t)` | `1 (1t)` / `5 (3t)` | `2 (2t)` / `16 (11t)` | `sync-todo` used; promotion lagged |
| `goal_report` / `COVERAGE.md` / `thin coordinator` / `dumb-human` / `prompt.md` | **`0 (0t)`** | **`0 (0t)`** | **`0 (0t)`** | **`0 (0t)`** | **0% adoption in live runs** |
| `<= 20-line` | `0 (0t)` | `0 (0t)` | `0 (0t)` | `3 (2t)` | Absent in `ProjA`; rare in `ProjB` |
| `3x` / `3-run` UX walkthrough video | `0 (0t)` | `0t` | `0 (0t)` | `walkthrough: 25 (14t)`, `.webm: 10t` (no `3x`) | `ProjB` runs `1x` video; `0` `3x-run` |
| `EXTERNAL` / `PARTIAL` / `DEFERRED` (ALL-CAPS) | `2` / `13` / **`0`** | `12` / `55` / **`0`** | `2` / `9` / **`0`** | `18` / `64` / `2` | `DEFERRED` almost unused |
| `freshSession` | `1 (1t)` | `3 (2t)` | `1 (1t)` | `10 (6t)` | Misunderstood as thread rotation |
| `t3_queue` | `14 (6t)` | `45 (30t)` | `11 (6t)` | `11 (10t)` | High manual-rescue noise |

---

## 3. `prompt.md` Advice Utilization Scorecard (Adopted vs Dropped vs Broken)

### 3.1 Six Core Mechanisms ([`2026-12-25-trusted-goal-patterns-analysis.md`](2026-12-25-trusted-goal-patterns-analysis.md) & Reference)

| # | Core Mechanism | Status | Exact 14h Evidence | Why It Failed to Stick |
| --- | --- | :---: | --- | --- |
| **1** | **Hard Role Separation + Tiny Coordinator Surface** (`<= 20`-line returns, no source/diff/log reads, `STATUS.md` + `git log -15` cold resume, `<= 2` fail escalation) | **PARTIAL** | Role separation works (critics read-only, file-disjoint worktrees). **BUT:** `<= 20`-line contract = `0` hits in `ProjA` / `3` in `ProjB` ASST; coordinators still bloated to `709–933` items (`ProjB r3–r6` all `> 900`, `ProjA MC#11` `836`); one GPU worker burned `93` items reading source; `AGENTS.md` downgraded `2-fail` to vague `"repeated real failures"`; `0` `ProjC` critics. | No mechanical output-length gate, no `2-fail` counter in `status.md`, and hand-authored takeover briefs pulled coordinators into verbose inline summaries. |
| **2** | **Two-Layer Prompt Architecture** (`AGENTS.md` + compact `< 10K` `/goal`, `goal-prompt.mjs <= 4,500` chars) | **BROKEN** | **`0 / 39`** sampled threads used verbatim `goal-prompt.mjs`; `32 / 39` (`82.1%`) were hand-authored brief pointers; `2` `ProjB` R5 workers dropped column-0 `/goal `; `ProjB` `AGENTS.md` bloated to `9,584 B` (wall-of-text bullets), `CHECKLIST.md` doubled to `8.1 KB`; `prompts-v12` lags `ProjA`'s `goal-prompt.mjs`; `ProjC` lacks `goal-prompt.mjs` entirely; `.cache/briefs/` hit `778` (`ProjA`) & `831` (`ProjB`) files. | Prose rules allow bypass: nothing blocks `t3_thread_launch` when prompt is hand-written or lacks `goal-prompt.mjs` signature; `4,000` vs `4,500` char cap conflicts across docs. |
| **3** | **Closed-Loop Continuation & Fail-Closed Exit** (`COVERAGE.md`, disk-gated `goal_report complete`, zero unmerged piles, zero API-hidden code) | **BROKEN** | `goal_report` = **`0` hits**, `COVERAGE.md` = **`0` hits**. `ProjA` ended with **`7` unmerged `feat/*` WTs** (`2` are `90` commits behind) + **`54` unwired API routes** / **`19/19` leaf panels**; `ProjB` had **`4` unwired C++ route families (`7` endpoints)** + `5` unmerged historical branches; `state.json` `requirementsDone` stale in **both** `ProjA` (`31/76` vs `30/76`) and `ProjB` (`23/80` vs `22/80`). | Not ported into `v11`/`v12` `goal-prompt.mjs` (`2026-12-26` rollout omitted `COVERAGE.md` and `goal_report`); zero API-to-UI wiring or unmerged-branch-age gate exists. |
| **4** | **Deterministic Pre-Transition Drift Audit & Honest `EXTERNAL` / `PARTIAL` / `DEFERRED` Labels** | **PARTIAL** | `sync-todo.mjs --check`, `privacy-scan`, `audit-guard`, `check-internal-ids` ran green regularly (`0` violations), and `STATUS.md` used `PARTIAL` honestly (`7` `ProjA`, `8` `ProjB`). **BUT:** `REQUIREMENTS.md` Pending Traceability table in `ProjB` still lists `[x]` IDs; `REQUIREMENTS.md` uses binary `[x]`/`[ ]` with zero `EXTERNAL` tags; `DEFERRED` = `0` `ProjA` hits; `43/49` `ProjA` prompts lacked spec files; `13` `ProjB` reqs silently omitted; `rclone check --one-way` conflicted with skill prose; `?` mojibake hit `ProjA` `visual-auditor.md` & `ProjB` `STATUS.md`; `ProjC` `IMPLEMENTATION-STATUS.md` was **5 days stale**. | `sync-todo.mjs --check` checks folder presence/budgets, **not** cross-file `[x]` parity (`REQUIREMENTS` <-> `STATUS` <-> `state.json`), traceability staleness, encoding/mojibake, or `operator-words` spec-file coverage. |
| **5** | **Explicit Four-Mode Operator Control** (`Automated`, `Semi-Automated` 4-checkpoint, `Ask First`, `Plan-Only`) | **IGNORED** | Only `Automated` (`18A`) and `plan-only` (flag drift on `visual-auditor`) are active. `Semi-Automated` 4-checkpoint contract and `Ask First` asset-approval pause mode do **not** exist in `goal-prompt.mjs`, `templates/`, or `v12`. (`Project C` hit `HARD STOP` without an `Ask First` handoff protocol, stalling `gpu-host-1` for `~1.5h`.) | Never implemented in `2026-12-26` rollout (`v11`/`v12`); `02-goal-dispatch` & `17A/17B` still lack a named 4-checkpoint / `Ask First` schema. |
| **6** | **Independent Adversarial Verification Beyond Unit Tests** (non-rubber-stamp visual auditor, worker self-visual proof, black-box `3x`-run UX video review) | **PARTIAL** *(was **BROKEN** pre-hardening)* | Pre-hardening: `ProjB` auditor rubber-stamped **`104/104` PASS**, `ProjA` passed **`19/25`** & missed regressions + `0` worker PNGs on `3/3` GPU hosts. Post-hardening: hardened auditors caught massive real P0s (`5 P0+5 P1`, `5 P0+4 P1+3 P2`, `50/106` R4 fail). **Still missing:** `prompts-v12/scripts/templates/visual-auditor.md` (`1,449 B`) is STILL soft/unhardened; `worker.md` has zero self-visual check; **`3x`-run black-box "dumb-human" UX video review = `0` hits** (`ProjB` records `1x` walkthrough only). | Quantitative visual rubrics were patched ad-hoc inside `ProjA` and `ProjB` locally instead of backported into `v12` with a mechanical audit-file validator. |

### 3.2 All 8 Mapped Adaptations ([`2026-12-25-trusted-goal-patterns-analysis.md`](2026-12-25-trusted-goal-patterns-analysis.md))

| # | Mapped Adaptation | Status | 14h Evidence & Gap |
| --- | --- | :---: | --- |
| 1 | Thin Coordinator + `STATUS.md` + `<= 20`-line worker contract | **PARTIAL** | `STATUS.md` rolled out in `ProjA`/`ProjB` (absent `ProjC`); `<= 20`-line contract absent; coordinators still hit `836–933` items. |
| 2 | Compact `/goal` (`< 10K`) pointing to `AGENTS.md` | **BROKEN** | `0/39` verbatim `goal-prompt.mjs`; brief sprawl (`778` + `831` files); `2` workers omitted `/goal `. |
| 3 | Explicit 4 Modes (`Automated`, `Semi-Automated`, `Ask First`, `Plan-Only`) | **IGNORED** | `Semi-Automated` 4-checkpoint & `Ask First` completely absent in `v12` & live repos. |
| 4 | 2-Fail Escalation to Re-Research & Re-Plan | **PARTIAL** | Present in `coordinator.md`/`worker.md`, weakened to `"repeated real failures"` in `AGENTS.md`; zero mechanical counter; `63/111` `ProjA` critic runs are `R2+` (`15` `R3`, `1` `R4`). |
| 5 | Honest `EXTERNAL` / `PARTIAL` / Typed `DEFERRED` table | **PARTIAL** | `PARTIAL` used in `status.md`; `EXTERNAL` used sparingly (`2` user, `12–18` asst) and never per-row in `REQUIREMENTS.md`; `DEFERRED` = `0` `ProjA` hits; no structured future-command table. |
| 6 | Deterministic Pre-Transition Drift Audit (same-commit parity) | **PARTIAL** | `sync-todo` + `privacy-scan` + `audit-guard` run green, but missed `state.json` drift (`31/76` vs `30/76`, `23/80` vs `22/80`), `ProjB` `REQUIREMENTS` traceability `[x]` drift, `5`-day stale `ProjC` status, and `?` mojibake. |
| 7 | Workstream Directory Isolation + Setup Dirty-Tree Audit | **USED** *(with pileup gap)* | Disjoint worktrees kept `DIRTY_OVERLAP_COUNT=0` across `11–15` concurrent WTs; **gap:** one `ProjA` branch had `52` dirty files, `ProjB` root had `19` dirty files, and branches aged to `90` commits behind `HEAD`. |
| 8 | Black-Box First-Time-User UX Video Review (`3x` majority) | **IGNORED** | `0` hits for `dumb-human` / `3x-run` review in both repos; `ProjB` records `1x` `walkthrough-1440x900.webm` inspected by same visual auditor (no task-card-only novice persona). |

### 3.3 Deployed Kit Drift Matrix (`prompts-v12` vs Live Repos)

| Artifact | `prompts-v12` | `ProjA` | `ProjB` | `ProjC` | Critical Drift / Defect |
| --- | --- | --- | --- | --- | --- |
| `goal-prompt.mjs` | `9,408 B` (LF) | **`10,243 B`** (LF, ahead) | `9,646 B` (CRLF = v12) | **MISSING** | `ProjA` added `operator-words.md` default check, `MISSING_ROTATION_PLACEHOLDER`, `MIN_MAX_CHARS=200`, atomic write, `readFlagValue()`, `<slug>` fix. |
| `templates/coordinator.md` | `2,721 B` | `2,493 B` | `2,576 B` | **MISSING** | `v12` L22 passes `--mode plan-only` (no `--todo`); `ProjA` & `ProjB` dropped `--tracked-in` / Drive `--exclude` from Step 6. |
| `templates/worker.md` | `1,589 B` | `1,826 B` | `1,612 B` (CRLF = v12) | **MISSING** | None require worker self-visual PNG inspection before handoff. |
| `templates/verifier.md` | `1,294 B` | `1,314 B` (`+ROTATION`) | `1,315 B` (CRLF = v12) | **MISSING** | `v12` & `ProjB` lack `{{ROTATION_BLOCK}}`. |
| `templates/visual-auditor.md` | **`1,449 B` (SOFT)** | **`3,171 B`** (hardened, `?` mojibake) | **`2,852 B`** (hardened, no `ROTATION`) | **MISSING** | Neither hardened rubric backported to `v12`; `ProjA` L1/L20 has `?` corruption. |
| `CHECKLIST.md` | `4,099 B` | `8,192 B` (at byte cap!) | `8,125 B` (stale tier cap) | **MISSING** | Doubled size with repo prose; hits `8,192 B` ceiling forcing rule drops. |
| `state.json` | No schema | `65,452 B` (append-only) | `56,946 B` (`989 L`, `840` vs `848`) | `7,407 B` | Missing `freshSession`, `supervisorItemCount` (`ProjA`/`ProjC`), ring cap, and stale-next-run validation. |

---

## 4. Concrete, Prioritized Fix Blueprint (Mechanical Gates > Prose)

*All proposed `.mjs` gates use Node.js `>= 20` built-ins only, zero runtime dependencies, cross-platform Windows/Linux/macOS parity, and zero personal/path leaks.*

### 4.1 Top 5 Immediate Fixes (Address `193 / 235` = `82.1%` of All Operator Turns*)

| Rank | Fix | Target Category & Exact Coverage | Impact-to-Effort |
| ---: | --- | --- | --- |
| **1** | **Move recurring supervision out of interactive web MCP approval loops** into local T3-native supervisor cron + single batched CLI helper (`state.json` + health + queue + dispatch) | Eliminates **`110 / 110`** `Always allow` clicks (**`46.8%`** of all `235` turns; `34` `ProjA` + `76` `ProjB`) | **MAX / Low** |
| **2** | **Extended Promotion & Cross-Ledger Parity Gate** (`sync-todo.mjs --check` + `check-docs-parity.mjs`): enforce `REQUIREMENTS.md` <-> `STATUS.md` <-> `state.json` counts, zero `[x]` in Pending Traceability, `operator-words` spec-file coverage, `EXTERNAL`/`DEFERRED` table, ASCII/mojibake scan, split `CHECKLIST.md` core (`<= 4 KB`) from domain addendum | Targets **`C04`: `39 / 107` substantive turns (`36.4%`)** | **Very High / Med** |
| **3** | **Add `--role supervisor` + `supervisor.md` + `check-supervisor-state.mjs`:** stop pinning `freshSession: true` forever to one thread (`bindToCurrentThread: false` OR auto-rotate at `700` items with schedule-ID unbind & hard `RETIRED` guard), require `supervisorItemCount` in `state.json`, cap `state.json <= 16 KB`, drain stale `t3_queue` before `settle`, and require `goal-prompt.mjs` provenance | Targets **`C10`: `29 / 107` substantive turns (`27.1%`)** + kills `2,264` / `1,594` / `874` / `1,037` breaches & `29` queue pileups | **Very High / Low** |
| **4** | **Unify Quantitative `visual-auditor.md` + Worker Self-Visual Gate + `check-visual-audit-rubric.mjs`:** merge `ProjA` (`2x–4x` crops, `36`-tile matte-clay zoom grid, VRAM/cliff check, `>= 3 P2 -> P1 HOLD`) + `ProjB` (`> 20%` overlay `P0`, `> 2` bars `P1`, `> 40%` dead void `P1`, internal leak scan) into **one** template; fail closed on missing per-image rows or missing worker PNG proof `mtime >= commit` | Targets **`C02 + C03`: `17 / 107` unique substantive turns (`15.9%`)** | **Very High / Med** |
| **5** | **Zero-Idle GPU-Host + Model-Cap + API-UI + Worktree Gates** (`check-idle-and-model-cap.mjs`, `check-api-ui-wiring.mjs`, `check-worktree-hygiene.mjs`): auto-trigger research/plan when pending TODOs lack `research.md`/`plan.md` or GPU hosts report `0% SM`; require explicit `modelSelection` & cap high-reasoning slots; block mounted backend routes missing frontend callers (`EXTERNAL`/`INTERNAL` tag required); cap worktrees (`<= 6`), behind-`HEAD` (`<= 25` commits), and `.cache/briefs/` (`<= 50` files / `7d` TTL) | Targets **`C01 + C05 + C06 + C07 + C09`: `32 / 107` unique substantive turns (`29.9%`)** | **High / Med-High** |

*\*Honest accounting note: Union of Fixes 2–5 touches **`83 / 107` (`77.6%`)** substantive turns (`ProjA 43/59`, `ProjB 40/48`) and Fixes 1–5 cover **`193 / 235` (`82.1%`)** total turns. Because some substantive turns are multi-topic (mixing defect reports with new feature design), treat `82.1%` as the addressed-turn ceiling rather than claiming zero future operator direction.*

---

### 4.2 `scripts/agent/goal-prompt.mjs` & Templates Delta (Generic, Zero-Leak Spec)

1. **Backport `ProjA`'s `goal-prompt.mjs` upgrades (`10,243 B`)** (`operator-words.md` default ledger check, `MISSING_ROTATION_PLACEHOLDER`, `MIN_MAX_CHARS = 200`, atomic write, `readFlagValue()`, `<slug>` substitution inside mode blocks) and add:
   - `--role supervisor` (validates `state.json` schema, outputs crisp wakeup/rotation prompt).
   - `--mode <automated|semi-automated|ask-first|plan-only>` (implements missing `semi-automated` 4-checkpoint and `ask-first` asset-approval pause blocks cleanly).
   - `--max-chars` single unified constant (`4,500` everywhere; kill conflicting `< 4,000` prose).
   - Optional `--emit-receipt` writing SHA-256 prompt hash to `.cache/prompt-receipts/` so `check-worktree-hygiene.mjs` / launch wrapper rejects hand-authored bypasses.
2. **Template Upgrades (all `< 3.5 KB`, pure 7-bit ASCII, zero mojibake, `{{ROTATION_BLOCK}}` in ALL 5 templates):**
   - `coordinator.md`: Enforce `<= 20`-line worker return contract, forbid reading diffs/source/full logs, fix Step 5 (`--role visual-auditor --todo <slug>`), restore Step 6 (`--tracked-in`, zero `PENDING_PROMOTION`, single-flight Drive mirror + `--exclude`), add explicit `2-fail -> re-research/re-plan` counter, require `modelSelection` on every `delegate_task`, add `zero-idle` research/plan dispatch line.
   - `worker.md`: Add **mandatory Self-Visual Proof** step for any UI/3D/render/GPU task (open fresh PNGs at high resolution on final commit before handoff; cite PNG paths + timestamp `>= commit`), `<= 20`-line stdout return (`<= 60`-line `status.md` summary), explicit `EXTERNAL`/`PARTIAL` table, `2-fail` stop rule.
   - `verifier.md`: Add `{{ROTATION_BLOCK}}`, require running `check-api-ui-wiring.mjs` + `check-docs-parity.mjs` + `check-visual-audit-rubric.mjs` (when visual) + `<= 60`-line `VERIFICATION` contract + structured `EXTERNAL` / typed `DEFERRED` block (no bare `"complete"` if any `EXTERNAL` row exists).
   - `visual-auditor.md`: Unified adversarial rubric combining `ProjA` + `ProjB` checks (Default `HOLD`, high-resolution inspection, `2x–4x` crop proofs, auto-`HOLD` on missing 36-tile zoom grids / `> 20%` overlay coverage / `> 2` stacked bars / `> 40%` dead void / `>= 3 P2 -> P1 HOLD` / internal-ID or demo leaks / VRAM ceiling / `0%` GPU cliffs / worker self-visual receipt check, mandatory 1-row-per-image quantitative table, zero rubber-stamp `"Clean / PASS"` lines). Optional `3x`-run task-card-only black-box UX walkthrough section for major UI milestones.
   - `supervisor.md` *(NEW)*: Single-page cold-start wakeup contract (`freshSession` != thread rotation!), `700`-item proactive self-rotation + schedule rebind & old-ID retire, `<= 16 KB` ring-buffered `state.json`, zero-idle GPU-host check + local-PC protection, strict model-slot cap audit, `t3_queue` stale drain, `100%` read-only on tracked repo files.

---

### 4.3 Six New Zero-Dep `.mjs` Mechanical Gates (Spec Summary)

1. **`check-supervisor-state.mjs`** (pre-wakeup & CI check):
   - Validates `state.json` schema (`<= 16,384 B`, bounded ring `recentWakeups` max `5`, required `supervisorThreadId`, `supervisorItemCount`, `freshSession`, `scheduledTaskId`, `nextScheduledRunUtc`, `modelSlotCap`, `maxWorktrees`).
   - Fails closed if `supervisorItemCount >= 700` without pending rotation, if `nextScheduledRunUtc` is in the past (`> 10 min` drift), if a retired thread still matches `boundThreadId`, or if conflicting duplicate counters exist (`840` vs `848`).
2. **`check-api-ui-wiring.mjs`** (pre-merge & verifier gate):
   - Scans mounted backend HTTP routes (configurable regex per repo: Go `mux`/`HandleFunc`, C++ route tables, Express/FastAPI) vs frontend `fetch`/client callers.
   - Fails closed on any mounted route with `0` UI references unless annotated `// @api-internal` or listed as `EXTERNAL` with rationale in `docs/progress/API-WIRING-ALLOWLIST.json`.
3. **`check-visual-audit-rubric.mjs`** (visual-gate closeout):
   - Counts staged PNGs in `gallery-*/` vs rows in `VISUAL_AUDIT.md` / `HARDENED_VISUAL_AUDIT.md` (must match `1:1`).
   - Rejects `PASS` verdicts if: generic boilerplate rows detected, `2x–4x` crop artifact count `== 0`, required multi-view/36-tile zoom grid absent, VRAM/cliff fields fail threshold, or worker `status.md` lacks self-visual PNG receipt with `mtime >= last code commit`.
4. **`check-worktree-hygiene.mjs`** (pre-dispatch & wakeup gate):
   - Runs `git worktree list --porcelain` + `git rev-list --left-right --count HEAD...<branch>`.
   - Warns/fails on `> 6` concurrent worktrees, branch `> 25` commits behind `HEAD` (must rebase/merge/archive), dirty root checkout during autonomous mode, stale merged branch refs `> 10`, or `.cache/briefs/` `> 50` files / `> 7` days old.
5. **`check-idle-and-model-cap.mjs`** (coordinator & supervisor pre-dispatch):
   - Reads live fleet snapshot + pending TODO dirs.
   - Fails closed if any active high-reasoning thread exceeds project slot cap (e.g., `5` or `2`), flags missing `modelSelection` inheritance risk, and outputs explicit `IDLE_ACTION:` list for (a) idle GPU hosts (`GPU SM < 5%` for `>= 2` consecutive probes) and (b) pending TODO dirs missing `research.md` or `plan.md`.
6. **`check-docs-parity.mjs`** (or flags inside `sync-todo.mjs --check`):
   - Cross-checks exact `[x]` / `[ ]` counts across `REQUIREMENTS.md`, `STATUS.md`, and `state.json` `requirementsDone`.
   - Fails if `REQUIREMENTS.md` Pending Traceability table lists any `[x]` ID, if active `operator-words.md` entries have `PENDING_PROMOTION` or lack target file refs, or if non-ASCII/mojibake `?`-replacement patterns (`disproven \? NEVER`, `M01\?M18`) appear in `scripts/agent/templates/*.md` or `docs/progress/*.md`.

---

### 4.4 `_AI/_Prompts/` (`v12 -> v13`) & `_AI/_Web-Skills/` (`v10 -> v11`) Delta

- **Strip Bloat & Resolve Conflicts (`v12 -> v13`):**
  - Remove duplicated Max-1 Queue / rotation / Drive paragraphs repeated across `08a`, `13b`, `18a`, `18b`, `autonomous-handoff.md`, `init-t3-supervisor.md`, `t3-code-agent/SKILL.md`, and `rotation-and-cron.md` -> keep **1 canonical spec** + 1-line references.
  - Reconcile **4 conflicting thresholds**: (1) prompt cap -> `4,500` everywhere (remove `< 4,000`); (2) rotation -> `warn 700 (sup) / 800 (coord/worker), drain 900, hard-cap 1,000` (remove stray `850`); (3) `visual-auditor` flags -> `--role visual-auditor --todo <slug>` everywhere; (4) `2-fail` escalation -> exact integer `2` in `AGENTS.md` + `init-t3-supervisor.md`.
  - Keep `CHECKLIST.md` strictly `<= 4 KB` (universal invariants only); move repo-specific domain checks to `docs/progress/CHECKLIST-DOMAIN.md`.
  - Onboard **`Project C`** onto the same kit (currently missing `CHECKLIST.md`, `STATUS.md`, `todos/`, `goal-prompt.mjs`, `templates/`, `sync-todo.mjs`, `audit-guard.mjs`, `privacy-scan.mjs`).
- **`_AI/_Web-Skills/` (`v10 -> v11`):**
  - **`project-drive-sync/SKILL.md`:** Reconcile `--one-way` prohibition vs live practice (`rclone check --one-way --size-only --fast-list`) -- document exact approved check flags + non-empty `decisions/`/`releases/` guard.
  - **`t3-code-agent/SKILL.md` & `rotation-and-cron.md`:** Explicitly state **`freshSession: true` does NOT rotate T3 `itemCount` on a bound thread**; require explicit `modelSelection` on every `delegate_task` call; require `t3_queue` drain before `settle`; ban manual `boundThreadId` pinning past `700` items; move multi-step web MCP supervision into local batched script/cron to kill the `46.8%` `Always allow` click tax.
  - **`supervisor-workflows/`:** Delete stale prose instructions duplicated from `v12` templates; point Wakeups to `check-supervisor-state.mjs` + `check-idle-and-model-cap.mjs` + `check-worktree-hygiene.mjs` JSON outputs instead of ad-hoc shell probing.
  - **Public-repo parity note:** See closing decision [`2026-12-26-gsd-core-adoption-and-overwatch-archive.md`](2026-12-26-gsd-core-adoption-and-overwatch-archive.md) for the subsequent architectural decision freezing `agent-overwatch` at `v1.4.0` in favor of upstream `@opengsd/gsd-core` + native per-harness MCPs.

---

*End of strictly read-only forensic audit report. All 4 mandatory sections fulfilled against verified live T3 telemetry (`370` active 14h threads), `100%` of both supervision transcripts (`235` turns, `0` parse discrepancy), `3` reference documents, kit mirrors, and live repository files across anonymized `Project A`, `Project B`, and `Project C`.*
