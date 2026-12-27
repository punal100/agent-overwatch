<!-- Generated deterministically by scripts/build-and-check.mjs -->
# Prompt Index (`prompts/`)

22 short-ID copy-paste prompts cleanly separated across two dedicated surfaces: 15 Gemini Web supervisor prompts under [`web/`](ALL-WEB-PROMPTS.md) and 7 T3 Code `/goal` prompts under [`t3/`](ALL-T3-GOALS.md). Every fenced prompt is either pure 1-click copy-paste (zero placeholders) or Line-2-only editable (zero placeholders on Line 3+).

## 1. Paste into Gemini Web (`ALL-WEB-PROMPTS.md`)

Paste these 15 prompts into a Gemini Web supervisor chat. Single-page sheet: [`ALL-WEB-PROMPTS.md`](ALL-WEB-PROMPTS.md).

| Prompt ID & Title | When to Use |
| :--- | :--- |
| [`takeover` — Fresh Web Chat Takeover & Pointer Handoff](web/takeover.md) | Starting a brand-new Gemini Web supervisor chat (edit only Line 2 `Project:` in Block A), or pasting Block B as-is to emit a `<= 20`-line pointer handoff before rotating out of a long chat. |
| [`status-steer` — Interactive Status, Realistic ETAs & Safe Steer](web/status-steer.md) | Everyday 1-click check-in (paste as-is, optionally appending a brief steer note underneath) to inspect repo HEAD, GSD health, operator-words Drive parity, parallel workstream and GPU saturation, active and completed T3 threads, receive grounded ETAs, and execute safe reversible steers while holding irreversible actions for approval. |
| [`truth-ro` — Strict Read-Only Ground-Truth Inventory](web/truth-ro.md) | Pure 1-click read-only 5-section ground-truth inventory across bugs/gaps, `.planning/` + active `operator-words*.md` shards, T3 fleet/GPUs, docs/tests/Drive parity, and `EXTERNAL` gates while holding all edits, T3 launches, and Drive writes until approved. |
| [`discuss-ro` — Grounded Read-Only Discussion Until Approved](web/discuss-ro.md) | Exploring an architecture, product, requirement, or workflow question (edit only Line 2 `Topic:`) grounded in live repo code, `.planning/`, `docs/research/`, and official docs via Web search while holding all edits, T3 launches, and Drive writes until approved. |
| [`dispatch-goal` — Dispatch a T3 Code GSD Goal from Web](web/dispatch-goal.md) | Launching any of the 7 T3 Code `/goal` templates (`goal-auto`, `goal-semi`, `goal-ask-first`, `goal-plan`, `goal-research-exp`, `goal-workstream-split`, `drift-close`) onto a dedicated `--ws` workstream and isolated T3 worktree (or clean root checkout for `goal-workstream-split`) from Gemini Web (edit only Line 2 `Goal:` and `Focus:`). |
| [`unattended-launch` — Pre-Autonomous Sweep & Unattended Window Launch](web/unattended-launch.md) | Running a pre-flight sweep and launching a parallel multi-workstream unattended autonomous T3 Code fleet (edit only Line 2 `Window:`, `Mode:`, and `Focus:` -- choosing `plan-first` to pause for `go` or `direct` to launch immediately). |
| [`experiment-launch` — Launch Parallel Autonomous R&D & Experimentation Workstream](web/experiment-launch.md) | Spinning up an isolated parallel `exp-` GSD workstream and T3 worktree running the autonomous `goal-research-exp` R&D loop concurrently alongside main coding and GPU tracks (edit only Line 2 `Repo:`, `Slug:`, and `Hypothesis:`). |
| [`workstream-split` — Convert Flat Planned Phases to Separated Workstreams](web/workstream-split.md) | Converting an already-planned flat `.planning/phases/` monolith into strictly file-disjoint separated `/gsd-workstreams` for immediate parallel T3 worktree fan-out (edit only Line 2 `Repo:` and `Mode:` -- choosing `plan-only` to inspect and propose a partition or `execute-split` to migrate, validate, and fan out). |
| [`gsd-upgrade` — Upgrade @opengsd/gsd-core Runtime & Legacy Projects](web/gsd-upgrade.md) | Upgrading the global `@opengsd/gsd-core` runtime across OpenCode and Antigravity (`runtime-upgrade`) or migrating and repairing legacy/older-GSD projects (`project-upgrade`) with zero silent drift (edit only Line 2 `Repo:` and `Mode:`). |
| [`debrief` — Return Debrief, Queue Cleanup & Read-Only Audit](web/debrief.md) | Pure 1-click return debrief after an autonomous or unattended run to pause active recurring schedules first, inspect landed work, audit operator-words Drive parity and parallel workstream/GPU saturation, flag completed threads for `thread-cleanup`, clear stale `t3_queue` items, and audit GSD health before dispatching the next step. |
| [`fleet-rotate` — Rebalance T3 Fleet/GPUs & Rotate Aging Threads](web/fleet-rotate.md) | Pure 1-click fleet audit across active T3 Code threads and remote GPU/SSH hosts to settle completed AI threads promptly, rotate aging threads with `< 3,500`-char successor prompts, clear stale `t3_queue` items, prune merged `W027` worktrees, and saturate idle GPUs and R&D workstreams. |
| [`thread-cleanup` — Audit, Settle & Archive Completed Threads + Prune Merged Worktrees](web/thread-cleanup.md) | Auditing completed, done, rotated, or retired AI-owned T3 Code threads for unlogged directives or findings, settling and archiving safe candidates via T3 MCP, draining `t3_queue`, and pruning cleanly merged stale `W027` worktrees (edit only Line 2 `Repo:` and `Mode:`). |
| [`web-research` — Cited Research to Evergreen docs/research/ & Drive](web/web-research.md) | Running authoritative live Web research (edit only Line 2 `Topic:`) with official documentation and changelogs first, persisting a dated report under `docs/research/`, and mirroring 1:1 to Google Drive. |
| [`drive-sync` — GSD-Aligned Google Drive Mirror & Parity Check](web/drive-sync.md) | Mirroring `.planning/`, multi-part active `docs/reference/requirements/` (`operator-words*.md`), evergreen `docs/research/`, and run `results/` to the canonical Google Drive project tree in single-flight additive mode (edit only Line 2 `Scope:` to `all`, `planning`, `research`, `requirements`, or `results`). |
| [`visual-audit` — Screenshot-First Visual & UI Audit](web/visual-audit.md) | Running a Gemini Web screenshot-first three-way disagreement visual audit (edit only Line 2 `Surface:`) with optional 3-run majority-rule black-box UX video review to emit raw findings and 100%-mapped root-cause fix proposals with binary pass/fail oracles. |

## 2. Paste into T3 Code (`ALL-T3-GOALS.md`)

Paste these 7 column-0 `/goal` prompts directly into a T3 Code OpenCode or Antigravity thread, or let Gemini Web launch them via `dispatch-goal`. Single-page sheet: [`ALL-T3-GOALS.md`](ALL-T3-GOALS.md).

| Prompt ID & Title | When to Use |
| :--- | :--- |
| [`goal-auto` — Automated GSD Delivery](t3/goal-auto.md) | Pure 1-click unattended autonomous `@opengsd/gsd-core` delivery loop in a workstream-isolated T3 Code thread (recommended harness: `opencode` with explicit `modelSelection` from `.agents/local/models.json` or global `~/.agents/models.json` and active context monitoring). |
| [`goal-semi` — Semi-Automated GSD Delivery (4 Checkpoints)](t3/goal-semi.md) | Pure 1-click semi-automated `@opengsd/gsd-core` delivery loop in a workstream-isolated T3 Code thread pausing strictly at 4 explicit operator decision checkpoints (recommended harness: `opencode` or `antigravity` with explicit `modelSelection` from `.agents/local/models.json` or global `~/.agents/models.json`). |
| [`goal-ask-first` — Asset & Visual-Gated GSD Delivery](t3/goal-ask-first.md) | Visual-, asset-, or architecture-gated `@opengsd/gsd-core` delivery in a workstream-isolated T3 Code thread (edit only Line 2 `Target:` and `Gate:`) that completes research, specs, and visual/asset previews first, pauses cleanly for explicit operator sign-off, and then executes and verifies once approved. |
| [`goal-plan` — Plan-Only GSD Research & Planning](t3/goal-plan.md) | Researching, specifying, and pre-planning upcoming phases or a parallel milestone inside an isolated GSD workstream (edit only Line 2 `Target:` and `Workstream:`) strictly for planning artifacts in a T3 Code thread (recommended harness: `antigravity` or `opencode` with explicit `modelSelection` from `.agents/local/models.json` or global `~/.agents/models.json`). |
| [`goal-research-exp` — Autonomous Iterative R&D & Experimentation Loop](t3/goal-research-exp.md) | Autonomous iterative research, forensic code-gap auditing, sandboxed experimentation, and benchmark-driven hypothesis iteration inside a dedicated `exp-` GSD workstream and isolated T3 worktree (edit only Line 2 `Workstream:`, `Hypothesis:`, and `Metric:`). |
| [`goal-workstream-split` — Convert Flat Planned Phases to Separated Workstreams](t3/goal-workstream-split.md) | Atomically migrating an already-planned flat `.planning/phases/` monolith into strictly file-disjoint `/gsd-workstreams` on a clean default-branch root checkout ready for immediate `N`-way parallel T3 worktree fan-out (edit only Line 2 `Origin:` and `Partition:`). |
| [`drift-close` — Planning-Drift Audit & Safe Milestone Close](t3/drift-close.md) | Pure 1-click 6-Point Planning-Drift Audit and safe Milestone Close sequence (with workstream isolation, YAML `status:` verification checks, and all `@opengsd/gsd-core` tool quirks guarded) in a T3 Code thread. |

## Related Links

- [`ALL-WEB-PROMPTS.md`](ALL-WEB-PROMPTS.md) — Web-chat-only copy-paste sheet (15 prompts).
- [`ALL-T3-GOALS.md`](ALL-T3-GOALS.md) — T3 Code `/goal`-only copy-paste sheet (7 prompts).
- [`../web-skills/README.md`](../web-skills/README.md) — The 3 lean Web skills.
- [`../README.md`](../README.md) — Repository overview.
