<!-- Generated deterministically by scripts/build-and-check.mjs -->
# Prompt Index (`prompts/`)

16 short-ID copy-paste prompts cleanly separated across two dedicated surfaces: 11 Gemini Web supervisor prompts under [`web/`](ALL-WEB-PROMPTS.md) and 5 T3 Code `/goal` prompts under [`t3/`](ALL-T3-GOALS.md). Every fenced prompt is either pure 1-click copy-paste (zero placeholders) or Line-2-only editable (zero placeholders on Line 3+).

## 1. Paste into Gemini Web (`ALL-WEB-PROMPTS.md`)

Paste these 11 prompts into a Gemini Web supervisor chat. Single-page sheet: [`ALL-WEB-PROMPTS.md`](ALL-WEB-PROMPTS.md).

| Prompt ID & Title | When to Use |
| :--- | :--- |
| [`takeover` — Fresh Web Chat Takeover & Pointer Handoff](web/takeover.md) | Starting a brand-new Gemini Web supervisor chat (edit only Line 2 `Project:` in Block A), or pasting Block B as-is to emit a `<= 20`-line pointer handoff before rotating out of a long chat. |
| [`status-steer` — Interactive Status, Realistic ETAs & Safe Steer](web/status-steer.md) | Everyday 1-click check-in (paste as-is, optionally appending a brief steer note underneath) to inspect repo HEAD, GSD health, active T3 threads/queues/worktrees, and remote GPUs, receive grounded ETAs, and execute safe reversible steers while holding irreversible actions for approval. |
| [`truth-ro` — Strict Read-Only Ground-Truth Inventory](web/truth-ro.md) | Pure 1-click read-only 5-section ground-truth inventory across bugs/gaps, `.planning/` + `operator-words.md`, T3 fleet/GPUs, docs/tests/Drive parity, and `EXTERNAL` gates while holding all edits, T3 launches, and Drive writes until approved. |
| [`discuss-ro` — Grounded Read-Only Discussion Until Approved](web/discuss-ro.md) | Exploring an architecture, product, requirement, or workflow question (edit only Line 2 `Topic:`) grounded in live repo code, `.planning/`, `docs/research/`, and official docs via Web search while holding all edits, T3 launches, and Drive writes until approved. |
| [`dispatch-goal` — Dispatch a T3 Code GSD Goal from Web](web/dispatch-goal.md) | Launching a T3 Code `/goal` thread from Gemini Web (edit only Line 2 `Goal:` and `Focus:`) after verifying live `.planning/` state, clearing `t3_queue`, and reading an explicit `modelSelection` from `.agents/local/models.json` (fallback: global `~/.agents/models.json`). |
| [`unattended-launch` — Pre-Autonomous Sweep & Unattended Window Launch](web/unattended-launch.md) | Running a pre-flight sweep and launching an unattended autonomous T3 Code window (edit only Line 2 `Window:`, `Mode:`, and `Focus:` — for instance `overnight 6h` or `until 08:00 local`, choosing `plan-first` to pause for `go` or `direct` to launch immediately). |
| [`debrief` — Return Debrief, Queue Cleanup & Read-Only Audit](web/debrief.md) | Pure 1-click return debrief after an autonomous or unattended run to pause active recurring schedules first, inspect landed work, clear stale `t3_queue` items, and audit GSD health before dispatching the next step. |
| [`fleet-rotate` — Rebalance T3 Fleet/GPUs & Rotate Aging Threads](web/fleet-rotate.md) | Pure 1-click fleet audit across active T3 Code threads and remote GPU/SSH hosts to harvest findings from settled threads, rotate aging threads with successor confirmation, clear stale `t3_queue` items, and rebalance idle hosts. |
| [`web-research` — Cited Research to Evergreen docs/research/ & Drive](web/web-research.md) | Running authoritative live Web research (edit only Line 2 `Topic:`) with official documentation and changelogs first, persisting a dated report under `docs/research/`, and mirroring 1:1 to Google Drive. |
| [`drive-sync` — GSD-Aligned Google Drive Mirror & Parity Check](web/drive-sync.md) | Mirroring `.planning/`, evergreen `docs/research/`, and run `results/` to the canonical Google Drive project tree in single-flight additive mode (edit only Line 2 `Scope:` to `all`, `planning`, `research`, or `results`). |
| [`visual-audit` — Screenshot-First Visual & UI Audit](web/visual-audit.md) | Running a Gemini Web screenshot-first three-way disagreement visual audit (edit only Line 2 `Surface:`) with optional 3-run majority-rule black-box UX video review to emit raw findings and 100%-mapped root-cause fix proposals with binary pass/fail oracles. |

## 2. Paste into T3 Code (`ALL-T3-GOALS.md`)

Paste these 5 column-0 `/goal` prompts directly into a T3 Code OpenCode or Antigravity thread, or let Gemini Web launch them via `dispatch-goal`. Single-page sheet: [`ALL-T3-GOALS.md`](ALL-T3-GOALS.md).

| Prompt ID & Title | When to Use |
| :--- | :--- |
| [`goal-auto` — Automated GSD Delivery](t3/goal-auto.md) | Pure 1-click unattended autonomous `@opengsd/gsd-core` delivery loop in a T3 Code thread (recommended harness: `opencode` with explicit `modelSelection` from `.agents/local/models.json` or global `~/.agents/models.json` and active context monitoring). |
| [`goal-semi` — Semi-Automated GSD Delivery (4 Checkpoints)](t3/goal-semi.md) | Pure 1-click semi-automated `@opengsd/gsd-core` delivery loop in a T3 Code thread pausing strictly at 4 explicit operator decision checkpoints (recommended harness: `opencode` or `antigravity` with explicit `modelSelection` from `.agents/local/models.json` or global `~/.agents/models.json`). |
| [`goal-ask-first` — Asset & Visual-Gated GSD Delivery](t3/goal-ask-first.md) | Visual-, asset-, or architecture-gated `@opengsd/gsd-core` delivery in a T3 Code thread (edit only Line 2 `Target:` and `Gate:`) that completes research, specs, and visual/asset previews first, pauses cleanly for explicit operator sign-off, and then executes and verifies once approved. |
| [`goal-plan` — Plan-Only GSD Research & Planning](t3/goal-plan.md) | Researching, specifying, and pre-planning upcoming phases or a parallel milestone inside an isolated GSD workstream (edit only Line 2 `Target:` and `Workstream:`) strictly for planning artifacts in a T3 Code thread (recommended harness: `antigravity` or `opencode` with explicit `modelSelection` from `.agents/local/models.json` or global `~/.agents/models.json`). |
| [`drift-close` — Planning-Drift Audit & Safe Milestone Close](t3/drift-close.md) | Pure 1-click 6-Point Planning-Drift Audit and safe Milestone Close sequence (with all `@opengsd/gsd-core` tool quirks guarded) in a T3 Code thread. |

## Related Links

- [`ALL-WEB-PROMPTS.md`](ALL-WEB-PROMPTS.md) — Web-chat-only copy-paste sheet (11 prompts).
- [`ALL-T3-GOALS.md`](ALL-T3-GOALS.md) — T3 Code `/goal`-only copy-paste sheet (5 prompts).
- [`../web-skills/README.md`](../web-skills/README.md) — The 3 lean Web skills.
- [`../README.md`](../README.md) — Repository overview.
