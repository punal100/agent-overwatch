# Forensic Audit & Late-2026 Research: `2026-12-24` Dual-Project Supervision Transcripts

- **Date (UTC):** `2026-12-24T10:21Z` (source bundle: `results/2026-12-24-dual-harness-task-audit-Removed-agent-overwatch/`)
- **Corpus Audited:** `2` full supervision transcripts (`126` total turns: `95` real human turns + `31` `Allow`-only turns)
  - Project A (`01_12C`): `538 KB`, `77` turns (`64` human + `13` Allow)
  - Project B (`02_08C`): `288 KB`, `49` turns (`31` human + `18` Allow)

---

## 1. Day-over-Day Trajectory (`2026-12-23` -> `2026-12-24`)

| Metric | `2026-12-23` Combined | `2026-12-24` Project A (`01_12C`) | `2026-12-24` Project B (`02_08C`) | Trend |
| --- | :---: | :---: | :---: | --- |
| **`Allow`-only turn ratio** | `57.3%` (`90/157`) | **`16.9%`** (`13/77`; `12` in 1 burst) | **`36.7%`** (`18/49`; `3` bursts: `8x`, `7x`, `3x`) | **Strong drop** (`57.3%` -> `24.6%` combined), but bursty multi-step turns remain |
| **`Verified against:` opening** | `98.6%` | `64/64` (`100%` of settled replies) | `31/31` (`100%`) | Sustained |
| **`What remains unverified` coverage** | `73%` | `57/64` (`89%`) | `26/31` (`84%`) | Improved |
| **Live `VIOLATION` flags** | `18` turns | `14` turns | `6` turns | Active skepticism sustained |
| **Verified `rclone check` receipts** | `22` | `17` | `15` | Sustained (`0` overwritten `results/`) |
| **Clean end-of-session handoff** | Clean | Clean (`T77`) | Clean (`T49`) | Sustained (`0` `Mode 1/2` or UI-reminder baggage) |

---

## 2. Seven Systemic Root-Cause Failures Caught on `2026-12-24`

Both independent projects hit the **exact same structural failure modes** on Dec 24 — confirming these are harness and workflow defects rather than single-project quirks:

### Failure 1 — `.cache/` Throwaway Test Sprawl & Test-Rebuilding Trap (Biggest New Finding)
- **Project A (`T64`, `T67`, `T68`):** `200+` `.cache/` directories held **`5,092` untracked scripts** (`.py`/`.mjs`/`.js`/`.ps1`/`.sh`) while tracked `tests/` held only `79` files, **`0` tracked synthetic/rendering harnesses**, and no master `tests/README.md`.
- **Project B (`T40`, `T42`, `T43`):** **`1,260` untracked scripts** sat in `.cache/` alongside scattered suites outside `tests/` and unregistered `ctest` files, while tracked tests hardcoded machine/host names instead of staying platform-agnostic.
- **Root Cause:** Our standing rule *"Keep prototypes in `.cache/`"* lacked a **Reuse-Before-Create** rule and a **Graduation Gate** (promoting any test harness run more than once into platform-agnostic tracked `tests/`).

### Failure 2 — Termination Lag, Verification Loops & Ideal-vs-Real Overfitting
- **Project A (`T64`, `T73`, `T75`):** `20+` hours produced strong progress on synthetic/ideal datasets while real blurry/non-ideal captures barely moved, and ETAs inflated to `6–9` hours (*"6~9 Hours is unacceptable you are over inflating the workflow"* / *"dont get into verification loop, actually test Virtual Ideal/Non-ideal Datasets and real Datasets"*).
- **Project B (`T22`):** Agents prematurely classified four `100%` locally buildable capabilities as *"Blocked / Future Work"* until the operator challenged the label and pointed to sibling patterns.

### Failure 3 — Repeated `> 4,000`-Char `/goal ` Launch Failures (Both Projects Again)
- **Project A (`T22`, `T45`):** Multiple worker launches failed to start because `/goal ` messages exceeded `4,000` characters (`4,286` chars on one lane).
- **Project B (`T16`):** Coordinator run 1 failed at `4,380` characters before reviving cleanly at `< 2,400` characters.
- **Root Cause:** No mechanical target cap (`<= 2,500` chars) enforced before calling `t3_thread_launch` / `delegate_task`.

### Failure 4 — AFK Supervisor Defaulted to Wrong Tier (Identical Override in Both Chats)
- On **both** Project A (`T49`) and Project B (`T29`), launching the 8-hour AFK handoff spun up a bulk-tier supervisor instead of the operator's requested high-reasoning visual auditor — forcing the exact same manual override in both chats (and triggering a `7x Allow` teardown/relaunch burst on Project B `T30–T36`).

### Failure 5 — Mid-Chat Verbatim Omissions & Dropped Words (Both Projects Again)
- **Project A (`T34`, `T68`, `T77`):** Live inspection caught dropped words in recorded `P256`/`P257` (`T34`), then `5+` missed session prompts had to be backfilled at `T68` (`P270`–`P276`) and again through `P281` at rotation (`T77`).
- **Project B (`T43`):** Operator had to issue the exact same reminder mid-chat (*"save my operator words locally and gdrive, so many you forgot to save"*).

### Failure 6 — Visual Proof Siloed Locally in `.cache/` & Empty-State UI Captures
- **Project B (`T44`, `T46`):** All **`254` newly captured UI/UX PNGs** sat exclusively on the local machine in `.cache/` with **`0` uploaded to Google Drive**, and analytics/chart views were captured without looping real datasets so empty/rough chart states slipped past visual sign-off until operator inspection.
- **Project A (`T69`):** Operator had to ask where result images were so they could be pasted into chat because fresh outputs remained buried in local `.cache/` instead of a dated Drive `results/` folder.

### Failure 7 — Worktree/Queue Pileup, Dead Legacy Code, Docs/UI Clutter & `17–21 KB` Replies
- **Worktree & queue accumulation:** Project A accumulated `6` unmerged branches since Dec 22 (`104` total stale local refs at `T30`), `3` unsent queued prompts on Successor #7 (`T63`), and an unclear remote background process name that initially looked like a sibling project's job until live `ps` proved it belonged to Project A's own virtual-real queue (`T63`).
- **Legacy dead code & UI/docs clutter:** Both projects triggered identical operator feedback (`T30` / `T17`: *"UI/UX and Docs Mainly both are unorganized cluttered and naming schemes look like dump, lack of sub folders"*), and Project B still carried a `6,047`-LOC legacy POC script (`T20`) days after moving past POC.
- **Oversized supervisor replies:** `8` replies on Project A (`max 20.7 KB` at `T40`, `17.4 KB` at `T74`) and `4` replies on Project B (`max 19.0 KB` at `T23`, `18.3 KB` at `T21`) exceeded `12 KB`, accelerating Web chat context bloat.

---

## 3. Verified Late-2026 External Research Grounding These Exact Failures

| Research Finding & Verified Citation | Confidence | Direct Mapping to `2026-12-24` Audit |
| --- | :---: | --- |
| **1. *Termination Lag: Coding Agents Solve Early but Stop Late*** — Musa Cim, Burak Topcu, Mahmut Taylan Kandemir (`arXiv:2611.14960`, Nov 11, 2026, `https://arxiv.org/abs/2611.14960`) | **HIGH** | Tracks Time to First Correct Patch (`TTFCP`) vs. Termination Lag (`TL`) across 5 models and 2 harnesses (`OpenHands`, `Mini-SWE`). `38–80%` of solved runs reach a correct patch early (averaging `1.3–3.6` patches), yet agents keep burning post-fix steps exploring and re-verifying — and in `1–8%` of cases **undo their earlier correct patch**, leaving the final solution broken. Directly explains `6–9 h` ETA inflation and verification loops (`T64`, `T75`). |
| **2. *Needle in the Repo (NITR): A Benchmark for Maintainability in AI-Generated Repository Edits*** — Haichao Zhu, Qian Zhang, Jiyuan Wang, Zhaorui Yang, Yuxin Qiu (`arXiv:2603.27745`, Mar 29, 2026, `https://arxiv.org/abs/2603.27745`) | **HIGH** | Across `21` C++ repository cases, `9` maintainability dimensions, and `23` coding-agent configurations, passing functional tests masks severe structural failure: best overall pass rate is `57.1%`, average is **`36.2%`**, and multi-step pass rate drops from **`53.5%` (micro) -> `20.6%` (multi-step)** (`64/483` behaviorally correct but structurally wrong outcomes — e.g. parallel copy-paste / shadow parsers violating *Reuse and Repository Awareness*). Directly explains the `5,092` + `1,260` `.cache/` throwaway script sprawl (`T67`, `T42`). |
| **3. *Benchmarking Coding Agents for System-Level Performance Optimization*** — Yanze Zhang et al. (`arXiv:2610.29695`, Oct 21, 2026, `https://arxiv.org/abs/2610.29695`) | **HIGH** | Across `1,755` independent optimization trials (`9` scaffolds/models × `65` multi-service instances under mixed-workload load tests), trials violating functional correctness or fairness gates score `0`, and realistic mixed workloads expose overfitting missed by isolated micro-tests. Directly explains `20+ h` of ideal-virtual progress without real blurry-footage gains (`T73`). |
| **4. *The 80% Problem: Why Agentic Coding Ships Fast But Creates Technical Debt*** — Addy Osmani / Ani Galstian (Augment Code, Apr–Sep 2026, `https://www.augmentcode.com/guides/the-80-percent-problem-ai-agents-technical-debt`) | **HIGH** | Documents four compounding failure modes once prompting continues past a prototype: assumptions propagate across generations, abstractions bloat, **dead code stays in place after supersession**, and happy-path tests miss non-functional/edge-case failures. Directly maps to lingering `6,047`-LOC POC code (`T20`), empty-state UI captures (`T46`), and cluttered docs/UI (`T30`, `T17`). |
| **5. *The Art of Loop Engineering*** (LangChain, Jun 16, 2026, `https://www.langchain.com/blog/the-art-of-loop-engineering`) + **Multi-Agent Verification Loop Overhead** (MachineLearningMastery, Nov 30, 2026, `https://machinelearningmastery.com/building-a-multi-agent-verification-loop-in-python-with-small-open-models/`) | **MEDIUM-HIGH** | Quantifies the latency/token tax of multi-agent Proposer-Critic-Judge loops (`~6.3×` slower, `~7.8×` token overhead vs. single-agent baseline) and recommends deterministic automated rubrics with tight retry bounds over open-ended LLM critic loops. |

---

## 4. Concrete `v1.5.0` & Standing-Skill Upgrades Recommended

1. **Two-Tier Test Discipline (Reuse-First + `.cache/` Graduation Gate):**
   - Replace bare *"keep prototypes in `.cache/`"* with: **(a) Reuse-Before-Create** (search tracked `tests/` and extend existing harnesses before creating any new script), **(b) Platform-Agnostic `tests/` Registry** (zero hardcoded hostnames, IPs, local paths, or vendor-VM assumptions, with a master `tests/README.md`), and **(c) Graduation Rule** (any `.cache/` harness run more than once graduates into `tests/` + `docs/reference/testing/` or is pruned).
2. **Stop-on-First-Green-Oracle & Paired Ideal + Real Smoke (`arXiv:2611.14960`, `arXiv:2610.29695`):**
   - Define **one explicit binary acceptance oracle** and a hard verification-pass cap (`<= 2` rounds) per Sprint Contract; commit and stop as soon as the oracle passes on exact `HEAD`.
   - Gate every ideal/synthetic optimization lane with an early paired **non-ideal / real-input smoke** so lanes cannot spend hours polishing ideal data while real inputs stall.
3. **Hard `/goal ` Target `<= 2,500` Chars (Zero `> 4,000`-Char Failures):**
   - Keep every `/goal ` pointer strictly `<= 2,500` chars (pointing to `.cache/briefs/<lane>.md`), leaving `1,500` chars of headroom below provider limits.
4. **Same-Turn Verbatim Logging (Byte-Exact) + Default High-Reasoning Visual AFK Supervisor:**
   - Record every mid-chat requirement, rename, or rejection via `record-prompt.mjs --file` (never hand-paraphrased, preventing dropped words like `P256`/`P257`) **in the exact same turn**, bundled inside the turn's single local script to avoid extra `Allow` clicks.
   - Default the single root-bound AFK supervisor to a **high-reasoning visual auditor** whenever visual sign-off is required.
5. **Visual Proof Must Land in Drive With Live Populated Data + Worktree WIP Cap (`<= 4`) + Concise Replies (`<= 6 KB`):**
   - Require visual closeouts to upload contact sheets / galleries to a dated Drive `results/` folder (never left only in local `.cache/`) and populate analytics/UI views with live/looping real inputs.
   - Cap concurrent unmerged worktrees (`<= 4`), prune merged/abandoned branches immediately, require explicit `git rm` of superseded legacy files, and keep routine Web replies `<= 6 KB` (writing large inventories to `.cache/` or Drive).

---

## 5. Locked-In Operator Decisions (`2026-12-24`, `P34`)

1. **`.cache/` test sprawl -> Skills + `AGENTS.md`:** Tighten the existing `.cache/` rule to reuse/extend tracked `tests/` first and graduate any harness run more than once into platform-agnostic `tests/` (or delete it).
2. **Verification loops & ideal-vs-real overfitting -> Lean `AGENTS.md` hardening only:** Keep `AGENTS.md` lean with a single binary acceptance oracle, hard verification cap, and early real-input smoke check on synthetic/ideal lanes.
3. **`> 4,000`-char `/goal ` failures -> Accepted as unavoidable:** Skip adding brittle character-counting prompt rules; rely on T3 Code fast-fail recovery.
4. **Mid-chat verbatim `operator-words` misses -> Lean Web Memory nudge (not skill bloat):** Treat as primarily a model-behavior limitation; keep a compact reminder in Gemini Memory rather than inflating skills.
5. **Mode naming -> `autonomous` only (manual is implied):** Retire `"AFK"` and `"Man-in-the-Loop"` naming across prompts and skills; normal interactive supervision is implied, and scheduled unattended runs are simply `autonomous`.
6. **Gemini Memory -> Lean & curated (not a bloated mess):** Expand slightly beyond the existing 2 Saved Info rules without adding volatile project state or noisy boilerplate.
