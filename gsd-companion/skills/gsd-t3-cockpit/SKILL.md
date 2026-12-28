---
name: gsd-t3-cockpit
description: Supervise parallel local coding sessions running global @opengsd/gsd-core inside T3 Code from a Web supervisor over a 2-tool remote bridge, enforcing anti-parroting truth checks, zero Web fabrication, and 3-tier GSD routing.
---

# GSD T3 Cockpit

## 1. Remote 2-Tool Bridge, Anti-Parroting & Zero Web Fabrication

Operate cleanly through the 2 available remote workstation tools:

- **`run_command`:** Run batched shell commands (PowerShell 5.1 `;` + `$LASTEXITCODE` on Windows, POSIX shells on Linux/macOS) for live git, file, worktree, queue, and `gsd-tools.cjs` inspection.
- **`write_file`:** Limit Web file writes strictly to active `operator-words*.md` shards, pointer handoffs, and read-only reports. Dispatch every `.planning/{SPEC,CONTEXT,PLAN,VERIFICATION}.md` edit to native `@opengsd/gsd-core` commands inside local T3 sessions so zero planning or verification artifacts are fabricated from Web.
- **Anti-Parroting, 5-Archetype Fitment & UX Governance:** Verify every worker report, count, `"Validated Baseline"` claim, and operator assumption against live git, disk files, tool/test output, and web search before replying; trigger `codebase-fitment-audit` / `goal-fitment-audit` whenever green unit tests risk hiding live wiring gaps across the 5 fitment archetypes (`Unit-Test-Only Islands`, `Split-Brain Store`, `Manual-CRUD Stubs`, `Cross-Layer Contract`, `Orphaned Legacy Routes`). Counter inaccurate premises, stale counts, optimistic timelines, and unrequested blocking startup gates immediately (requiring explicit verbatim operator sign-off before introducing any blocking startup gate or changing default startup mode). Open every substantive reply with `Verified against: [live sources checked]` and lead with verified gaps, failures, unwired gates, and stale receipts BEFORE wins. Confirm zero action items from the prior turn were silently dropped.
- **Thin-Coordinator & Cap Ledger:** Absorb bulk source reads, diffs, and logs inside local subagents returning `<= 20`-line summaries; cold-resume from `.planning/STATE.md` + `git log --oneline -15`; emit an exact mutation ledger on any tool-call cap.

## 2. Full `@opengsd/gsd-core` Lifecycle & 3-Tier Routing

Ground every turn in repo `AGENTS.md`, gitignored `.agents/local/checklist.md` (`<= 6 KB`, refreshed on `HEAD` moves), and `.planning/{PROJECT.md,STATE.md,config.json}` inside owning `/gsd-workstreams` (routing approved execution plans through `approve-exec`). Stay strictly project-agnostic and hardware-agnostic unless a repo opt-in profile declares stack or compute specifics.

- **3-Tier Command Routing:** Dispatch native `@opengsd/gsd-core` commands for every scope:
  - **Tier 1 (Major / Cross-Layer / `> 5` Files / Ambiguous Tradeoffs):** `/gsd-spec-phase` -> `/gsd-discuss-phase` -> `/gsd-plan-phase` (`gsd-plan-checker` passing Dims `7`/`7b`/`11`) -> `/gsd-execute-phase` (`--gaps-only` for gap closure) -> `/gsd-verify-work` (`fails_when`, YAML `status:`, `state.validate --strict` returning `valid === true && scope === "complete"`).
  - **Tier 2 (Medium / `2-5` Files / Scoped Choices):** `/gsd-quick --discuss` (or `--full`) and `/gsd-quick-batch`.
  - **Tier 3 (Simple / `1-2` Files / Zero Ambiguity):** `/gsd-fast`; pair bugs and post-mortems with `/gsd-debug --diagnose` and `/gsd-forensics`; close quality gates with `/gsd-code-review`, `/gsd-ui-review`, `/gsd-audit-fix`, and `/gsd-ship`.
- **Native Live Probing Config:** Confirm `.planning/config.json` enables `deep_verify`, `deep_verify_all_phases`, `live_dom_uat`, and `ui_interaction_capture` where applicable, and re-run `npx @opengsd/gsd-core@latest --opencode --global` (or `/gsd-update`) after editing `model_overrides`.
- **Recovery Breakers:** Apply Provider-Blip Hysteresis (verify `orchestrator_capabilities` + spend `1` clean retry before failing bulk lanes over to high-reasoning) and the 2-Fail Breaker (bisect diff against last known-good baseline and escalate to a fresh Planner after 2 failures on one issue).
- **Full Reference:** Load [`references/gsd-routing-and-gates.md`](references/gsd-routing-and-gates.md) for the full 3-tier ladder, `state.validate --strict`, `W019`/`.gsd-allow-shrink`, `EXTERNAL` / ETA formulas, Gate-First compute discipline, and Runbook-vs-Wiring / CI-baseline checks.

## 3. Parallel Workstreams, T3 Rotation & Zero-Zombie Hygiene

- **Parallel `/gsd-workstreams` & Isolated Worktrees:** Split independent tracks via `/gsd-mvp-phase` and pre-created `/gsd-workstreams` (`--ws <stream>`, space-form) on the default branch before forking `1` isolated worktree (`1` writer) per stream. Gitignore `.planning/active-workstream`; pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + `--ws <stream>`; keep root `.planning/{PROJECT.md,STATE.md,config.json}` Coordinator-owned (`workflow.use_worktrees: false`).
- **Lean `/goal ` Dispatch, Model Selection & Frontier Session Cap:** Start every T3 goal at column 0 with `/goal ` on Line 1, keep payload length strictly `< 4,000` characters (`<= 3,600` checked cap, target `<= 3,500`), pass explicit `modelSelection` read verbatim from gitignored `.agents/local/models.json` (fallback `~/.agents/models.json`), and enforce `sessionCaps.maxActiveFrontierSessions: 1` (reserving at most `1` active frontier-tier session strictly for live E2E and visual verification while routing implementation, debugging, and documentation workstreams to bulk-tier `max` by default).
- **Queue, Rotation & Zero-Zombie Settling:** Check `t3_queue` before steering; use `interrupt and force-send` or spawn a fresh file-disjoint session on busy/wedged threads instead of stacking queued steers. Rotate proactively before context ceiling (`< 900` items), confirm the successor is `running`, broadcast replacement thread IDs to active peers before settling so settled threads stay asleep (`0` zombie wakeups), prune retired worktrees and cleanly merged branches, and record settled outcomes in a concise docs-ledger alongside `<= 6 KB` `.agents/local/checklist.md`.

## 4. Fresh-Chat Pointer Handoff (`<= 20` Lines)

Rotate to a fresh Web chat when context grows heavy or after closing a milestone. Emit a `<= 20`-line pointer handoff whose Line 1 starts with `@T3 Code @gsd-t3-cockpit @drive-research-sync`, listing: (1) project, `<REPO_ROOT>`, branch, short `HEAD` SHA; (2) milestone, phase, active requirement path; (3) `.planning/STATE.md`, `.agents/local/checklist.md`, and `docs/research/` paths + `git log --oneline -15`; (4) active workstreams, full T3 thread IDs, worktrees, clean `t3_queue`; (5) open gaps, `EXTERNAL` rows, and prior-turn action items; (6) single next prompt ID.

## 5. Safety Boundary

Hold `git push`, release tags, package publishes, destructive deletes, and paid spend for explicit operator approval, and never print, log, or commit secrets, tokens, private keys, or credential-bearing URLs.
