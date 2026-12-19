# Lean Web AI Supervisor Prompts (21 @skill Catalog + Fallback Cards)

Lean, vendor-neutral operator prompts for supervising local coding sessions from a Web AI (**Gemini Web**, **Claude Web**, **ChatGPT Web**) when your standing `@skills` are loaded. **Primary path:** invoke semantic `@skill` triggers such as `@supervisor-workflows`, `@t3-code-agent`, `@pc-dev-workspace`, `@project-drive-sync`, and `@web-session-handoff`; let the loaded skill bundles carry the rules so chat context stays small and does not rot. The 21-prompt catalog below is the canonical minimal-word library; the semantic-slug fallback cards near the bottom cover runtimes without skill loading. CLI-generated contracts remain available from `node scripts/agent/overwatch.mjs prompt --kind <web-schedule|web-instructions|web-handoff|cron-supervisor|orchestrator-goal|worker-slice|adversarial-verifier>`.

## The 4-Part Formula

```text
@<skill> + <PROJECT> ONLY + <exact action / file pointer> + <output cap & gate>
```

Keep the whole prompt to 1-3 lines total and let the loaded `@skills` carry the detailed rules. Pin the project scope with `<PROJECT> ONLY` on every prompt, point at exact files instead of pasting logs, and close with a hard output cap plus the gate that decides whether work pauses or proceeds.

## Placeholders

Replace only the angle-bracket placeholders inside your live chat or schedule UI. Keep real connector names, machine-local paths, project IDs, and model slugs out of tracked repository files.

## Lean Fast-Ship Policy (Default for Every Prompt)

- **Routine inner loop <5s:** on routine commits/merges run `git diff --check`, privacy scan, targeted tests for touched modules, and verbatim `docs/reference/requirements/operator-words.md` check; heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans (when project uses Drive/rclone) run only on explicit milestone/release gates.
- **Fast-ship verifiers:** skip per-branch read-only verifiers on <=5 files, doc/comment-only changes, conflict syncs, and R2+ fixups; merge directly on green compiled/targeted tests. When a milestone/release/UI verifier runs, it is ONE task-first L3 pass with a strict stopping rule blocking ONLY on functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts (never comments or doc phrasing).
- **Content-anchored fresh artifacts:** never walk gitignored paths and never stamp or rely on HEAD SHA alone; combine tracked-source mtime <= binary mtime via `git ls-files` (excluding generated build manifests) with `.cache/build-stamp.json` storing the git-tracked input tree/dirty hash AND the produced artifact SHA-256.
- **Supervisor, rotation and anti-polling:** Always-ON 15m Single T3-Side Skeptical Supervisor (`everyMs: 900000`, continuous always-ON with no fixed expiry unless operator adds one) on one root-bound `projectId`-pinned thread per project (`workspaceStrategy: { type: "root" }`); `/goal` wakeup, `.cache/briefs/t3-supervisor.md` + `.cache/t3-supervisor/state.json`, `bindToCurrentThread: true` + `freshSession: true` supervisor-only (never on Main Orchestrator), flexible model lock (100% bulk across all lanes OR high-reasoning tier ONLY on the single supervisor with 100% bulk coding orchestrators/workers), anti-premature `1 wakeup = 1 turn` / `ALL_MILESTONES_VERIFIED_IDLE`, zero `Start-Sleep` / `t3_thread_wait` polling loops. Ignore false-positive `SESSION_ROTATION_REQUIRED`/`RESEARCH_STALE` from frozen local telemetry when no session is active; no mid-wave rotation while child workers are running: drain active wave first, confirm successor running before settle.
- **Worktree budget and KV-cache:** cap parallel feature worktrees at <=3 disjoint domain/vertical slices (never file-level micro-splits); single-owner hotspot config files (`package.json`, build configs, schemas); dependency-ordered sequential merges; separate frontend/backend remote build locks when multiple queues exist; clean `.cache/briefs/` after use; keep static rules first at the top of prompts/templates and volatile timestamps/counters out of prompt prefixes.

| Placeholder | Replace With |
| --- | --- |
| `<PROJECT>` | Target project or repository identifier |
| `<TOPIC>` | Specific feature, bug class, or research focus area |
| `<MILESTONE>` | Release or milestone label for pre-live hardening |
| `<PHASE_1>` | Headless/API phase that must land first |
| `<PHASE_2>` | UI/preview phase that follows |
| `<SHARED_DATASET>` | Shared dataset or media folder identifier |
| `<HAZARD_OR_DEFECT>` | Missing clip category or defect class |
| `@<T3_CONNECTOR>` | Mention for your connected T3 Code MCP connector |
| `@<REMOTE_MCP_BRIDGE>` | Mention for your connected host-level Remote MCP bridge |

## 21 Lean & Mean `@skill` Prompt Examples

### Start, Status & Pulse Checks

**Cold-start takeover (brand-new chat only):**

```text
@supervisor-workflows @pc-dev-workspace @t3-code-agent @project-drive-sync Take over <PROJECT> ONLY. Cold-start verify live T3, operator-words.md, TODO.md, and (when project uses Drive/rclone) raw `.md` Drive INDEX.md/receipt. Report ground truth + VIOLATIONs (<=15 lines) and STOP.
```

**Standard supervision check (replaces repeated copy-paste check blocks):**

```text
@supervisor-workflows supervision-check for <PROJECT> ONLY. Delta since last check, blockers/VIOLATIONs, and 1 bounded steer if needed (<=12 lines).
```

**Ultra-fast mid-run pulse:**

```text
@t3-code-agent Pulse check <PROJECT> ONLY: active threads, stalls >=25m, rotation cutoffs, queue count. <=8 lines, no steer.
```

**ETA & live-testing readiness check:**

```text
@pc-dev-workspace <PROJECT> ONLY: verify live prereq scripts, open blockers, and unverified gates. Give realistic ETA + exact go/no-go checklist for live testing (<=12 lines).
```

### Research, Features & Pre-Live Hardening

**Research & plan before coding:**

```text
@supervisor-workflows research-and-plan for <PROJECT> ONLY on <TOPIC>. Cited web research first (official docs/papers/issues), then propose scoped worktree lanes. Stop before steering.
```

**Pre-live deep audit kickoff:**

```text
@supervisor-workflows pre-live-audit for <PROJECT> ONLY on <MILESTONE>. Cited edge cases first, then steer active orchestrator into parallel worktrees + Read-Only high-reasoning verification.
```

**New feature / requirement (Priority #0 verbatim enforced):**

```text
@pc-dev-workspace <PROJECT> ONLY: record this verbatim in operator-words.md first, then brief & steer active orchestrator (worktree-only, no merge/push): <1-3 line spec>.
```

**Enforce build order / strict scope boundary:**

```text
@pc-dev-workspace <PROJECT> ONLY: build <PHASE_1> headless/API first, then <PHASE_2> UI/preview. Record verbatim in operator-words.md and steer active orchestrator.
```

### Debugging, Failures & Recovery

**Broken script / bug report (zero terminal-dump paste):**

```text
@pc-dev-workspace <PROJECT> ONLY: read `.cache/<error>.log` (do not guess). Root-cause the failure, record my objection verbatim in operator-words.md, and steer a surgical fix + regression test.
```

**Network blip recovery (no model downgrade):**

```text
@t3-code-agent <PROJECT> ONLY: host network blip cleared. Check orchestrator_capabilities and retry failed runs on the exact same required modelSelection (never downgrade tiers). <=8 lines.
```

**Quota restored / account verified recovery:**

```text
@t3-code-agent <PROJECT> ONLY: quota/account restored. Verify live capability, rotate any orchestrator >=150m cleanly, resume stalled work on required tiers, and report active links (<=10 lines).
```

**Wrong model / provider drift catch:**

```text
@t3-code-agent <PROJECT> ONLY: VIOLATION check - active worker used wrong model. Resolve required tier via `overwatch.mjs models`, interrupt wrong run, relaunch on exact resolved tier, report SHA/link.
```

### Parallelism, Bookkeeping & Drive Hygiene

**Check under-utilization & parallelism (single-project locked):**

```text
@t3-code-agent <PROJECT> ONLY: audit worker utilization and delegate_task parallelism. Flag solo-coding or sleep-timer polling as VIOLATION and steer independent slices if idle. <=10 lines.
```

**Thread bookkeeping & queue cleanup:**

```text
@t3-code-agent <PROJECT> ONLY: inspect `t3_queue` + unsettled completed threads. Cancel verified handled callbacks only, settle completed non-active threads, report before/after counts (<=8 lines).
```

**Drive sync, raw `.md` check & workspace audit (when project uses Drive/rclone):**

```text
@project-drive-sync <PROJECT> ONLY: verify live code/ receipt vs HEAD and run read-only `--audit-workspace` (INDEX.md, docs/, zero Google Docs/.docx, _COMPLETE.json). Sync single-flight if clean and behind.
```

**Generate test data/asset prompts (when test data or media are needed):**

```text
@project-drive-sync @pc-dev-workspace <PROJECT> ONLY: check shared `<SHARED_DATASET>` first (when Drive/shared data is used), identify missing <HAZARD_OR_DEFECT> assets, and write concise generation prompts to Drive `research/<topic>.md`.
```

### Schedules, Audits, Upgrades & Handoff

**1x hourly operator-gated scheduled wakeup:**

```text
@supervisor-workflows Run `hourly-wakeup` for <PROJECT> ONLY (1x/hr max). Emit all 5 fields non-empty; delta-only <=12 lines when healthy; pause for human decisions.
```

**Continuous always-ON scheduled wakeup:**

```text
@supervisor-workflows Run `unattended-wakeup` for <PROJECT> ONLY (1x/hr max). Emit all 5 fields; take only reversible research-backed choices vetted by T3 read-only peer review; halt on merge/push/tag/secrets/destructive actions.
```

**Deep compliance audit:**

```text
@supervisor-workflows deep-compliance-audit for <PROJECT> ONLY. Audit omissions vs operator-words.md, live wiring, fresh artifacts, and Drive receipt. File:line gaps only.
```

**Zero-interference harness upgrade:**

```text
@supervisor-workflows harness-upgrade for <PROJECT> ONLY to `agent-overwatch` latest in an isolated temp worktree. Zero disruption to running jobs; pass verify/audit/doctor --strict and prune worktree.
```

**Clean session rollover (open brand-new chat after):**

```text
@web-session-handoff @project-drive-sync Close <PROJECT> ONLY: flush unsaved decisions/research to Drive `.md` docs first, update `INDEX.md`, emit a <=20-line pointer-only handoff for a brand-new chat.
```

## Capability Notes

- **Drive layout (when project uses Drive/rclone):** raw `.md` `INDEX.md` + mandatory `docs/` folder; reference `drive-code-sync.mjs --audit-workspace` for read-only workspace audits and keep native Google Docs/`.docx` out of agent docs.
- **Model tiers:** resolve every launch with `node scripts/agent/overwatch.mjs models --tier <tier>` from `.agent-harness.local.json` -> global config -> T3 settings; the optional `cron` tier helps resolve the Always-ON 15m Single T3-Side Supervisor (`everyMs: 900000`), and the flexible lock allows 100% bulk tier on supervisor+orchestrator+workers OR high-reasoning tier ONLY on the single supervisor with 100% bulk coding orchestrators/workers.
- **Global role skills:** sync the five `overwatch-*` skills (`overwatch-orchestrator`, `overwatch-worker`, `overwatch-verifier`, `overwatch-cron-sweep`, `overwatch-drive-ship`) with `agent-overwatch skills sync --apply`; keep project skills in `<repo>/.agents/skills/` and use `duplicate-skill-dirs` checks to catch legacy provider skill folders.
- **Living docs:** archive completed sections with `node scripts/agent/overwatch.mjs archive`; keep `_handoff/HANDOFF.md` and `INDEX.md` a `<=1-page pointer map`.
- **Control plane:** enforce a hard single-project scope lock (`projectId`; `allProjects=true` only when explicitly asked for a cross-project fleet view), prefer event-driven `delegate_task` over sleep timers, and follow `t3-code-agent` for the complete `mode: "steer"` and safe `t3_queue` drain protocol.
- **Drive receipts (when project uses Drive/rclone):** treat `DRIVE_CODE_MIDWAVE_LAG` as an advisory for clean receipts behind `HEAD` and `DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE` as stale-receipt warnings.
- **Cadence:** run Web scheduled supervision at `1x/hour` beside the Always-ON 15m Single T3-Side Supervisor, and emit delta-only reports (`<= 12-15` lines when healthy).
- **Anti-drift & reply hygiene:** confirm successor `running` via `t3_thread_list` + `session-record --successor-running true` before settle (`SUCCESSOR_NOT_RUNNING`); escalate repeated `VIOLATION` on 2 consecutive turns via `session-record --violation <code>` (`VIOLATION_ESCALATION_REQUIRED`) to a bounded cleanup worker; quota-lock via `overwatch.mjs models --lock-tier <bulk|...>` / `--provider-override <spec>` / `--unlock` keeping providers enabled; keep delta-only replies `<= 12-15` lines, `Always allow` Turn 1, and `<= 20`-line handoffs.
- **Proof gates:** when hosts/accelerators/capabilities are declared, verify every declared host on target without silent local or degraded fallback (`runtimeProof.hosts`/Compute Lease, linked required runtime capability utilization when declared, fail closed on `RUNTIME_CPU_FALLBACK`), never-blame-input raw inputs/artifacts/logs inspection, and cold-start launchability (real end-to-end startup/execution appropriate to the project type: CLI, library, service, UI, or app; fresh rendered UI/output when UI/visual output exists) before milestone/release sign-off.
- **Lean Fast-Ship defaults:** routine inner loop <5s (`git diff --check`, privacy scan, targeted tests, verbatim operator-words); heavy `audit --strict`, `doctor --strict`, Diataxis, and Drive workspace scans (when project uses Drive/rclone) only explicit milestone/release gates; skip per-branch verifiers on <=5 files/doc/comment-only/conflict syncs/R2+ fixups; ONE task-first L3 milestone/release/UI pass blocks ONLY on functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts (never comments or doc phrasing); content-anchored fresh artifacts (tracked-source mtime <= binary mtime via `git ls-files` excluding generated build manifests + `.cache/build-stamp.json` input tree/dirty hash and artifact SHA-256; never walk gitignored paths or stamp only HEAD SHA); Always-ON 15m Single T3-Side Skeptical Supervisor (`everyMs: 900000`, root-bound `projectId`-pinned thread per project, `/goal` wakeup, `.cache/briefs/t3-supervisor.md` + `.cache/t3-supervisor/state.json`, `bindToCurrentThread: true` + `freshSession: true` supervisor-only, never on Main Orchestrator, flexible model lock 100% bulk OR high-reasoning supervisor-only + 100% bulk coding workers, anti-premature `1 wakeup = 1 turn` / `ALL_MILESTONES_VERIFIED_IDLE`, zero `Start-Sleep`/`t3_thread_wait` loops); ignore false-positive `SESSION_ROTATION_REQUIRED`/`RESEARCH_STALE` from frozen local telemetry when no session is active; no mid-wave rotation while child workers are running (drain active wave first, confirm successor running before settle); zero `Start-Sleep`/`t3_thread_wait` polling loops; <=3 disjoint worktrees with single-owner hotspot config files (`package.json`, build configs, schemas), dependency-ordered sequential merges, separate frontend/backend remote build locks when multiple queues exist, clean `.cache/briefs/` after use; static rules first with volatile timestamps/counters out of prompt prefixes (KV-cache).

## Fallback Cards (Runtimes Without Skill Loading)

Use these semantic-slug cards only when a runtime cannot load `@skills`. Each card opens with `@supervisor-workflows`, stays under 1,800 characters, and points to `t3-code-agent` as the single owner of steer and `t3_queue` drain rules. Invoke semantic slugs only; positional numbers are retired. Initialize one project's Always-ON 15m Single T3-Side Supervisor with `@supervisor-workflows init-t3-supervisor` (see [`../skills/supervisor-workflows/references/init-t3-supervisor.md`](../skills/supervisor-workflows/references/init-t3-supervisor.md)).

| Semantic slug | Mode / tier | When to use |
| --- | --- | --- |
| `supervision-check` | Interactive / fast tier | Mid-wave live-state pass with delta-only output |
| `research-and-plan` | Interactive / high-reasoning tier | Cited research before scoping worktree lanes |
| `pre-live-audit` | Interactive / high-reasoning tier | Pre-release edge-case audit and hardening kickoff |
| `hourly-wakeup` | Recurring Web schedule / fast tier | Operator-gated 1x/hour wakeup with forced 5 fields |
| `unattended-wakeup` | Continuous always-ON schedule / fast tier | Autonomous reversible choices with T3 peer review |
| `deep-compliance-audit` | Interactive / high-reasoning tier | Omission, wiring, artifact, and Drive integrity audit |
| `harness-upgrade` | Maintenance / interactive | Zero-interference upgrade plus Always-ON 15m supervisor init via `init-t3-supervisor` |
| `web-session-handoff` | Rollover / interactive | Flush durable docs and emit pointer-only handoff |

### supervision-check

```text
@supervisor-workflows @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE> Supervision check for <PROJECT> ONLY (single-project scope lock; pass projectId on T3 calls). Verify live T3 threads + subagents, worktrees, rotation cutoffs, stale t3_queue, Drive code/_DRIVE_SYNC_RECEIPT.json SHA vs HEAD, early SESSION_COMPACTED compaction, and verifier proof. Load pc-dev-workspace, t3-code-agent, project-drive-sync, supervisor-workflows, web-session-handoff; follow t3-code-agent steer and safe t3_queue drain rules. Resolve model tiers with `node scripts/agent/overwatch.mjs models --tier <tier>` using .agent-harness.local.json. Report `Verified against:` + delta-only gaps (<=12 lines when healthy); steer once only if needed.
```

### research-and-plan

```text
@supervisor-workflows @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE> research-and-plan for <PROJECT> ONLY on <TOPIC>. Verify live state first; cite official docs/papers/issues (Context7 or web search) before proposing scoped isolated worktree lanes with explicit modelSelection via `node scripts/agent/overwatch.mjs models --tier <tier>`. Use event-driven `delegate_task` or `t3_thread_launch` pointers <1,500 chars; stage specs in .cache/briefs/<lane>.md. Report `Verified against:` + cited plan (<=15 lines) and stop before steering. Follow t3-code-agent steer and safe t3_queue drain rules.
```

### pre-live-audit

```text
@supervisor-workflows @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE> pre-live-audit for <PROJECT> ONLY on <MILESTONE>. Verify live state first; research cited edge cases (official docs, papers, issue trackers) and report them before steering. Then steer the active orchestrator into isolated worktrees with explicit modelSelection per lane and independent read-only high-reasoning verification (`edit: deny`) covering Omission Audit, Wiring & Default-Path Check, content-anchored Fresh-Artifact Check (tracked-source mtime <= binary mtime via git ls-files excluding generated build manifests + .cache/build-stamp.json input tree/dirty hash and artifact SHA-256; never walk gitignored paths or stamp only HEAD SHA), Provider-Blip Hysteresis (verify orchestrator_capabilities + 1 clean retry before bulk tier to high-reasoning tier failover), and Anti-Substitution (Blocked/PARTIAL/STUB/DEFERRED stay open). Lean Fast-Ship: inner loop <5s on routine commits, heavy audit --strict/doctor --strict/Diataxis/Drive workspace scans (when project uses Drive/rclone) only milestone/release, skip per-branch verifiers on <=5 files/doc/comment-only/conflict syncs/R2+ fixups, ONE task-first L3 pass blocks ONLY on functional bugs/failing real tests/silent CPU fallback/unwired/default-OFF/privacy-frozen leaks/merge conflicts (never comments/doc phrasing), <=3 disjoint worktrees/single-owner hotspot config files (package.json, build configs, schemas)/dependency-ordered sequential merges/separate frontend-backend locks when multiple queues exist/clean .cache/briefs/. Keep specs in .cache/briefs/<lane>.md, messages <1,500 chars, `Verified against:` + file:line gaps. Follow t3-code-agent steer and safe t3_queue drain rules.
```

### hourly-wakeup

```text
@supervisor-workflows @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE> Run `hourly-wakeup` for <PROJECT> ONLY (1x hourly max; delta-only <=12 lines when healthy; pause for human decisions). Load pc-dev-workspace, t3-code-agent, project-drive-sync, supervisor-workflows, web-session-handoff; sync global role skills via `agent-overwatch skills sync --apply` if missing; enforce single-project scope lock. no mid-wave rotation while child workers are running (drain active wave first, confirm successor running before settle); zero Start-Sleep/t3_thread_wait polling loops. Emit ALL 5 fields non-empty: QUEUE_CLEANUP (t3_queue targetRunId; follow t3-code-agent safe drain rules; STALE_QUEUE_CALLBACKS/queuedStaleCount; session-record --queued-stale 0 only after drain with `_handoff/HANDOFF.md` evidence), DRIVE_RECEIPT (code/_DRIVE_SYNC_RECEIPT.json SHA vs HEAD; DRIVE_CODE_STALE_HEAD vs DRIVE_CODE_MIDWAVE_LAG advisory; DRIVE_CODE_RECEIPT_STALE; raw INDEX.md + docs/ + drive-code-sync.mjs --audit-workspace), ORCHESTRATOR_GATE (wakeup --json; rotate at >=150m/>=800 items/>=30 runs/SESSION_COMPACTED; Always-ON 15m supervisor healthy root-bound projectId-pinned; never freshSession on Main Orchestrator; 1x/hour Web cadence beside 15m supervisor), STALL_&_PARALLEL (>=25m stalls; Thin-Coordinator event-driven delegate_task and explicit modelSelection via overwatch.mjs models --tier <tier> including cron tier; 2-4 lanes; Provider-Blip Hysteresis (verify orchestrator_capabilities + 1 clean retry before bulk tier to high-reasoning tier failover); Anti-Substitution), EXTERNAL_SEARCH (1 cited query + URL hourly, stale >=90m, or NO_NEW_WAVE_DELTA only if HEAD/lanes unchanged). Report `Verified against:` + 5 fields + thread IDs. Rotate thread every 12-15 wakeups via web-handoff.
```

### unattended-wakeup

```text
@supervisor-workflows @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE> Run `unattended-wakeup` for <PROJECT> ONLY (1x hourly max; continuous always-ON supervision; delta-only <=12 lines when healthy). Always-ON 15m Single T3-Side Supervisor: everyMs: 900000, root-bound, projectId-pinned, /goal wakeup, .cache/briefs/t3-supervisor.md + .cache/t3-supervisor/state.json, bindToCurrentThread: true + freshSession: true supervisor-only (never on Main Orchestrator), 1 wakeup = 1 turn / ALL_MILESTONES_VERIFIED_IDLE, zero Start-Sleep/t3_thread_wait loops. no mid-wave rotation while child workers are running (drain active wave first, confirm successor running before settle). inner loop <5s, heavy audit --strict/doctor --strict/Diataxis/Drive workspace scans (when project uses Drive/rclone) only milestone/release, skip per-branch verifiers <=5 files/doc/comment-only/conflict syncs/R2+ fixups, ONE task-first L3 pass blocks ONLY real defects (never comments/doc phrasing), clean .cache/briefs/, static rules first KV-cache. Use the same forced 5-field checklist as hourly-wakeup: QUEUE_CLEANUP, DRIVE_RECEIPT, ORCHESTRATOR_GATE, STALL_&_PARALLEL (Provider-Blip Hysteresis), and EXTERNAL_SEARCH/NO_NEW_WAVE_DELTA. Autonomous decision rule: research docs/papers/forums, pick the safest reversible option consistent with operator-words.md, route rationale/alternatives/rollback through active T3 main session + independent read-only T3 peer-review (`edit: deny`). Log decisions in docs/ and `_handoff/HANDOFF.md`; keep operator-words.md human-only. Halt only on hard safety boundaries (destructive action, missing credentials/billing, operator-words.md conflict) or verified completion. Follow t3-code-agent steer and safe t3_queue drain rules; rotate every 12-15 wakeups via web-handoff.
```

### deep-compliance-audit

```text
@supervisor-workflows @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE> deep-compliance-audit for <PROJECT> ONLY. High-reasoning deep compliance audit companion to hourly-wakeup/unattended-wakeup. Verify live state first; report `Verified against:` + concrete file:line gaps, then steer active T3 main session with zero duplicate spawns. Always-ON 15m Single T3-Side Supervisor (everyMs: 900000, root-bound, projectId-pinned, /goal wakeup, freshSession: true supervisor-only, never on Main Orchestrator, 1 wakeup = 1 turn / ALL_MILESTONES_VERIFIED_IDLE), no mid-wave rotation with child workers (drain active wave first, confirm successor running). 1) Omission Audit vs docs/reference/requirements/operator-words.md and pinned manifests, not just diff lines. 2) Research evidence: audit logs for RESEARCH_EVIDENCE or RESEARCH_NEEDED: plus before/after performance measurements on runtime/compute changes. 3) Wiring & fresh artifacts: live production wiring, non-mocked E2E enablement test for default OFF guards, content-anchored Fresh-Artifact Check (tracked-source mtime <= binary mtime via git ls-files excluding generated build manifests + .cache/build-stamp.json hash and artifact SHA-256; never walk gitignored paths; tested binaries and artifacts built after the latest patch commit). 4) Drive integrity (when project uses Drive/rclone): code/_DRIVE_SYNC_RECEIPT.json SHA vs HEAD, --check-dedupe (`rclone dedupe --dedupe-mode list`), atomic _COMPLETE.json markers, immutable snapshots/, raw INDEX.md + docs/ + drive-code-sync.mjs --audit-workspace. 5) Single-project scope lock; follow t3-code-agent steer and safe t3_queue drain rules. Confirm Omission Audit, Wiring & Default-Path Check, Fresh-Artifact Check.
```

### harness-upgrade

```text
@supervisor-workflows @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE> harness-upgrade for <PROJECT> ONLY to `agent-overwatch` latest in an isolated temporary worktree `chore/overwatch-v<ver>` branched from the active base. Inspect t3_thread_list(includeSubagents=true) first to map live sessions so active workloads are never disrupted. Do not spawn a colliding duplicate; steer the active T3 main session instead. Run `agent-overwatch upgrade --repo .` dry-run then `--apply`, preserving `.agent-harness.json`, the managed AGENTS.md block, and project-owned rules. Pass `node scripts/agent/overwatch.mjs verify --repo . --skip-hooks`, `node scripts/agent/overwatch.mjs audit --repo . --stage all --strict`, and `node scripts/agent/overwatch.mjs doctor --repo . --redact-paths --strict`. Land clean commits, prune via git worktree remove + git worktree prune, and when project uses Drive/rclone, refresh Drive via single-flight `drive-code-sync.mjs --check-dedupe --apply`; never stack a second sync on the same folder. Single-project scope lock; follow t3-code-agent steer and safe t3_queue drain rules. Report `Verified against:` + results.
```

### web-session-handoff

```text
@supervisor-workflows @web-session-handoff @<T3_CONNECTOR> @<REMOTE_MCP_BRIDGE> Close <PROJECT> ONLY. Open a brand-new chat for the handoff; use a fresh chat instead of pasting into an existing long chat. Flush unsaved decisions, rejected dead ends, and verified research into durable repo docs first (and Drive docs when the project uses Drive/rclone): store docs under docs/ and research/, update raw .md INDEX.md (when Drive is used), run read-only drive-code-sync.mjs --audit-workspace (when Drive is used), and keep operator-words.md human-only. Emit a <=20-line pointer-only handoff (<=5 constraints/dead ends with WHY, KNOWN GAP: lines, Stranger Test) for a brand-new chat. Incoming session resolves tiers via overwatch.mjs models, verifies live t3_thread_list(includeSubagents=true), INDEX.md, docs/, operator-words.md, and TODO.md, opens with `Verified against:`, and STOPs for the operator's next prompt. Single-project scope lock; follow t3-code-agent steer and safe t3_queue drain rules.
```

## Continuous Always-ON Safety Boundaries

The Always-ON 15m Single T3-Side Skeptical Supervisor and `unattended-wakeup` playbook keep continuous supervision moving without relaxing verification or governance. Allowed autonomously: recover `>= 25m` stalls, drain verified stale `t3_queue` callbacks, rotate Main Orchestrator only at clean milestone boundary with `0` running children if compacted/degraded (confirm successor `running` via `t3_thread_list` before `settle`), cited web research, and clean milestone Drive syncs. Forbidden autonomously: `git push`, merge `main`, release tags, deleting user data/caches, mutating `rclone dedupe`, relaxing `operator-words.md`/licenses, paid APIs. Use this split to decide whether a choice may proceed autonomously or must halt for the operator:

- **Allowed autonomously (cite web research + pass independent T3 `edit: deny` peer review + log rationale/alternatives/rollback in `docs/` and `_handoff/HANDOFF.md`):**
  - Reversible architecture, module layout, data-structure, or algorithm choices consistent with `operator-words.md`.
  - Regression/property-based test design, profiling optimizations with zero fidelity loss, and first-time-user UI/UX polish backed by docs/forum evidence.
  - Worktree lane splits, stalled-lane restarts, mechanical `_handoff/HANDOFF.md` rotation, 12-15 wakeup `web-handoff` thread rotation, and local-to-Drive doc reconciliation.
- **ALWAYS halts and escalates to the human operator:**
  - Destructive or irreversible actions (deleting user data, dropping branches/tags, `git push --force`, publishing packages or releases, mutating production state).
  - Touching secrets, credentials, OAuth tokens, API keys, or paid billing/wallet actions.
  - Any conflict with `docs/reference/requirements/operator-words.md` that cannot be resolved without waiving a requirement, lowering fidelity, or marking a synthetic/mocked proxy `DONE`.
  - Writing AI-authored prose into `operator-words.md` (that file remains strictly human-only verbatim authority).

## Related Workflows

- [`scheduled-wakeup.md`](scheduled-wakeup.md) - Canonical `overwatch.mjs prompt --kind web-schedule` contract and Always-ON 15m Single T3-Side Supervisor arming steps (`init-t3-supervisor` reference)
- [`web-session-handoff.md`](web-session-handoff.md) - Canonical `overwatch.mjs prompt --kind web-handoff` pointer-only handoff template
- [`web-custom-instructions.md`](web-custom-instructions.md) - Drop-in 3-rule vendor-neutral Web AI custom instructions (`overwatch.mjs prompt --kind web-instructions`)
- [`recovery-playbooks.md`](recovery-playbooks.md) - 11-scenario failure, drift, and missed-rotation recovery playbooks
- [`docs/how-to/web-supervisor-prompts.md`](../../docs/how-to/web-supervisor-prompts.md) - How-to guide for selecting and running the 21-prompt catalog and fallback cards
- [`docs/how-to/operator-prompting-guide.md`](../../docs/how-to/operator-prompting-guide.md) - Lean prompt formula, research scorecard, and prompt library
