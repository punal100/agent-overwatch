<!-- Generated deterministically by scripts/build-and-check.mjs -->
# Prompt Index (`prompts/`)

34 optional quick-reference prompts separated across two surfaces: 24 Gemini Web supervisor prompts (25 blocks, `<= 1,800` chars each) under [`web/`](ALL-WEB-PROMPTS.md) and 10 T3 Code `/goal` prompts (`<= 2,400` chars each) under [`t3/`](ALL-T3-GOALS.md). Every fenced block is either 1-click or Line-2-only editable.

## 1. Gemini Web Quick-Reference Prompts (`ALL-WEB-PROMPTS.md`)

Web skills act proactively on plain-English requests; use these 24 prompts as optional quick-reference starters. Single-page sheet: [`ALL-WEB-PROMPTS.md`](ALL-WEB-PROMPTS.md).

In a brand-new Web chat, use Turn 1 to lock project scope and context, then run `@LocalPC` / `@T3 Code` MCP checks starting on Turn 2 (e.g., `@LocalPC @T3 Code check status`).

| Prompt ID & Title | When to Use |
| :--- | :--- |
| [`handoff-resume` — Fresh Web Chat Resume & Lean Pointer Handoff](web/handoff-resume.md) | Two-turn fresh Gemini Web chat bootstrap locked to one project (lock context on Turn 1, then run Block A on Turn 2 once MCP activates), or paste Block B as-is to emit a two-turn handoff before rotating out of a long chat. |
| [`status-and-steer` — Live Status Check, Realistic ETAs & Safe Steer](web/status-and-steer.md) | Pure 1-click check-in (optionally append a brief note below the block) to verify live repo, GSD health, and global fleet status, report gaps before wins, and apply safe reversible steers. |
| [`verify-claims` — Strict Read-Only Ground-Truth Verification](web/verify-claims.md) | Pure 1-click skeptical read-only audit verifying worker claims, test counts, wiring, `VERIFICATION.md` receipts, and `operator-words*.md` compliance against live disk and `HEAD` while holding all edits. |
| [`discuss-readonly` — Grounded Read-Only Discussion Before Planning](web/discuss-readonly.md) | Grounded read-only scoping, architecture tradeoffs, and counter-evidence research preparing native `/gsd-spec-phase` and `/gsd-discuss-phase` inputs while holding all edits and launches (edit Line 2). |
| [`approve-execution` — Approve & Dispatch Agreed Plan Through GSD](web/approve-execution.md) | Approving the plan agreed in the immediately preceding turn so execution runs strictly through local `@opengsd/gsd-core` commands and drains authorized software work continuously (edit Line 2 optionally). |
| [`dispatch-goal` — Dispatch a T3 Code GSD Goal from Web](web/dispatch-goal.md) | Launching any of the 10 T3 Code `/goal ` prompts (`autonomous-phase`, `guided-phase`, `spec-and-discuss`, `plan-phase`, `run-experiment`, `split-workstreams`, `close-drift`, `probe-and-fix-ui`, `audit-wiring`, `improve-autonomously`) (edit Line 2). |
| [`launch-unattended` — Preflight Sweep & Unattended Window Launch](web/launch-unattended.md) | Running pre-launch health and provider checks, then launching parallel workstream-isolated T3 Code sessions for an unattended execution window under global session caps (edit Line 2). |
| [`launch-self-improvement` — Launch Closed-Loop Autonomous Self-Improvement](web/launch-self-improvement.md) | Launching or steering closed-loop autonomous `@opengsd/gsd-core` self-improvement with 4-part high-ambition stretch framing bounded by external proof and separate gate reporting (edit Line 2). |
| [`handoff-dump` — Structured Drive Context Dump & Lean Fresh-Chat Pointer](web/handoff-dump.md) | Pure 1-click starter (or ask in plain English to handoff / context dump) to write a secret-scrubbed 5-file dump locally and to Drive `handoffs/`, returning the two-turn fresh-chat handoff (Turn 1 `<= 20`-line pointer + Turn 2 live MCP check). |
| [`launch-experiment` — Launch Isolated Time-Boxed R&D Experiment](web/launch-experiment.md) | Launching a bounded, isolated R&D experimentation workstream after verifying blocking production gates are clear and locking an empirical baseline on `HEAD` (edit Line 2). |
| [`split-workstreams` — Partition Planned Phases Into Parallel Workstreams](web/split-workstreams.md) | Splitting flat or sequential planned phases into strictly file-disjoint parallel `/gsd-workstreams` on a clean default branch before fanning out isolated worktrees (edit Line 2). |
| [`upgrade-gsd` — Upgrade Global @opengsd/gsd-core & Project Config](web/upgrade-gsd.md) | Upgrading the global `@opengsd/gsd-core` runtime, aligning project `.planning/config.json` and global local skills (`~/.gemini/config/skills/`, `~/.config/opencode/skills/`, `~/.agents/skills/`), or both (edit Line 2). |
| [`session-debrief` — Post-Window Debrief, Schedule Stop & Ground-Truth Audit](web/session-debrief.md) | Pure 1-click debrief after returning from an unattended window to disable recurring schedules first, audit landed commits and receipts on `HEAD`, clear stale queues, and choose the next step. |
| [`rotate-fleet` — Rotate Aging Threads & Rebalance Global T3 Fleet](web/rotate-fleet.md) | Pure 1-click fleet maintenance to rotate threads nearing `750` items (`< 900` cap), disable or retarget schedules before settling, clear stale queues, and verify global session caps. |
| [`cleanup-threads` — Settle Completed Threads & Prune Merged Worktrees](web/cleanup-threads.md) | Auditing completed or retired AI-owned T3 Code threads, disabling schedules before settling, pruning merged worktrees and branches, and keeping active directives synced to Drive (edit Line 2). |
| [`audit-test-cache` — Audit .cache/ Scripts, Test Suites & CI Wiring](web/audit-test-cache.md) | Auditing untracked `.cache/` scripts vs tracked `tests/`, verifying per-file real execution, full-suite coverage breadth, zero skipped regressions, ephemeral ports, and active CI wiring (edit Line 2). |
| [`check-workstation` — Clean-Room Workstation & Bootstrap Readiness Audit](web/check-workstation.md) | Auditing clean-workstation cold-start readiness: launchers, Node `>= 24` & `@opengsd/gsd-core`, global local skill directories, browser tools, source-mtime rebuilds, and docs freshness (edit Line 2). |
| [`cleanup-codebase` — Read-Only Dead Code, Wrapper & Docs Hygiene Audit](web/cleanup-codebase.md) | Auditing dead code, duplicate wrappers, unreferenced modules, orphan worktrees/branches, and stale documentation across the repo before approving cleanup edits (edit Line 2). |
| [`research-web` — Cited Official-Docs-First Research to docs/research/ & Drive](web/research-web.md) | Running official-docs-first live Web research with explicit counter-evidence lookup, saving a dated cited report to evergreen `docs/research/`, and mirroring additively to Drive (edit Line 2). |
| [`sync-drive` — Single-Flight Additive Google Drive Mirror & Parity Check](web/sync-drive.md) | Mirroring project planning, docs, handoffs, or E2E media additively to Google Drive with single-flight `rclone` retries, runtime-only `_AI/` checks, and one-way size parity verification (edit Line 2). |
| [`audit-visual-ui` — Screenshot & Live Visual UI Audit](web/audit-visual-ui.md) | Auditing live screenshots, `2x`-`4x` crops, or browser E2E videos in `.cache/e2e-media/` against specs and `operator-words*.md` using numeric micro-UX thresholds and bounded polish caps (edit Line 2). |
| [`probe-and-triage-ui` — Dispatch Live Browser E2E Probe & GSD Triage](web/probe-and-triage-ui.md) | Launching live compiled-stack human-like browser E2E probing, horizontal clipping and micro-UX verification, local `.cache/e2e-media/` capture, and 3-tier GSD remediation from Web (edit Line 2). |
| [`reconstruct-requirements` — Reconcile Verbatim Operator Directives & Specs](web/reconstruct-requirements.md) | Cross-checking active `operator-words*.md` shards against `.planning/REQUIREMENTS.md` and live codebase reality to catch silently dropped or unverified directives (edit Line 2). |
| [`audit-wiring` — Skeptical Live Wiring, Store & Contract Audit](web/audit-wiring.md) | Running a skeptical read-only audit across live production callers, persisted stores, routes, cross-layer contracts, and testing docs to expose disconnects hidden behind green unit tests (edit Line 2). |

## 2. T3 Code `/goal` Prompts (`ALL-T3-GOALS.md`)

Paste these 10 column-0 `/goal` prompts directly into an OpenCode or Antigravity thread, or dispatch via `dispatch-goal`. Single-page sheet: [`ALL-T3-GOALS.md`](ALL-T3-GOALS.md).

| Prompt ID & Title | When to Use |
| :--- | :--- |
| [`autonomous-phase` — Deliver Planned Phases End-to-End](t3/autonomous-phase.md) | Pure 1-click autonomous `@opengsd/gsd-core` phase delivery inside a workstream-isolated T3 Code thread with Step-1 native workflow loading and verified `HEAD` receipts. |
| [`guided-phase` — Guided GSD Delivery With Operator Checkpoints](t3/guided-phase.md) | Pure 1-click semi-automated `@opengsd/gsd-core` delivery inside a workstream-isolated T3 Code thread that pauses cleanly at spec, scope, milestone, and external decision checkpoints. |
| [`spec-and-discuss` — Research-First Spec & Discussion Before Editing](t3/spec-and-discuss.md) | Running Step-1 native `/gsd-spec-phase` and `/gsd-discuss-phase` with `Context7` and official-docs research to lock boundaries and decisions before writing code (edit only Line 2). |
| [`plan-phase` — Plan-Only Spec, Discussion & Verified Plan Check](t3/plan-phase.md) | Running a strict plan-only `@opengsd/gsd-core` pass through `/gsd-plan-phase` and `gsd-plan-checker` with zero product-code edits (edit only Line 2). |
| [`run-experiment` — Time-Boxed R&D & Experimentation Loop](t3/run-experiment.md) | Running an isolated, time-boxed `@opengsd/gsd-core` R&D experiment with a validated hypothesis contract, empirical baseline vs candidate proof on `HEAD`, and evergreen `docs/research/` output (edit only Line 2). |
| [`split-workstreams` — Partition Planned Phases Into Parallel Workstreams](t3/split-workstreams.md) | Migrating flat or sequential `.planning/phases/` into strictly file-disjoint parallel `/gsd-workstreams` on a clean default branch without losing phase artifacts (edit only Line 2). |
| [`close-drift` — Audit & Close Verification, Wiring & Planning Drift](t3/close-drift.md) | Pure 1-click audit and closure of open verification drift, stale receipts, wiring gaps, and `.planning/` state drift inside a T3 Code thread. |
| [`probe-and-fix-ui` — Live Compiled-Stack UI Probe & 3-Tier Remediation](t3/probe-and-fix-ui.md) | Loading `verifying-live-ui` and `improving-autonomously` to run live compiled-stack browser verification, horizontal clipping checks, local `.cache/e2e-media/` captures, and GSD UI fixes (edit only Line 2). |
| [`audit-wiring` — Skeptical Live Wiring, Store & Contract Audit](t3/audit-wiring.md) | Auditing live production callers, persisted stores, routes, cross-layer contracts, and testing docs to expose disconnects hidden behind green unit tests and routing fixes via `@opengsd/gsd-core` (edit only Line 2). |
| [`improve-autonomously` — Closed-Loop Autonomous GSD Self-Improvement](t3/improve-autonomously.md) | Autonomous `@opengsd/gsd-core` improvement with 4-part stretch framing, 10x perf/codebase reduction, and external proof (edit Line 2). |

## Related Links

- [`ALL-WEB-PROMPTS.md`](ALL-WEB-PROMPTS.md) — Web-chat-only quick-reference sheet (24 prompts, 25 blocks).
- [`ALL-T3-GOALS.md`](ALL-T3-GOALS.md) — T3 Code `/goal`-only copy-paste sheet (10 prompts).
- [`../skills/README.md`](../skills/README.md) — The 3 gerund Web skills and 1-hop references.
- [`../local-skills/orchestrating-gsd/SKILL.md`](../local-skills/orchestrating-gsd/SKILL.md) — Local GSD orchestrator and 10 individual goal files under `references/goals/`.
- [`../local-skills/verifying-live-ui/SKILL.md`](../local-skills/verifying-live-ui/SKILL.md) — Local live UI and micro-UX verifier skill.
- [`../local-skills/improving-autonomously/SKILL.md`](../local-skills/improving-autonomously/SKILL.md) — Local autonomous self-improvement skill with 4-part stretch framing.
- [`../templates/testing-and-verification/README.md`](../templates/testing-and-verification/README.md) — Drop-in project testing and verification hub.
- [`../README.md`](../README.md) — Companion kit overview.
