---
name: gsd-t3-cockpit
description: Steer local OpenCode and Antigravity sessions running global @opengsd/gsd-core inside T3 Code from a Web supervisor over a 2-tool remote MCP bridge.
---

# GSD T3 Cockpit

## 1. Remote MCP 2-Tool Surface & Thin-Coordinator Isolation

Operate cleanly through the 2 available remote workstation tools:

- **`run_command`:** Run batched Windows PowerShell 5.1 inspection, GSD CLI queries, git status/log checks, queue hygiene, and SSH/GPU probes. Chain statements with `;` and check `$LASTEXITCODE`.
- **`write_file`:** Write scoped planning briefs, handoff notes, or markdown reports to explicit paths.
- **Thin-Coordinator isolation:** Keep bulk source reads, full diffs, and raw command logs inside subagents or T3 workers returning compact `<= 20`-line summaries; resume every cold start strictly from `.planning/STATE.md` + `git log --oneline -15`.
- **Self-reliant resolution & per-step Git check:** Resolve Web-side technical questions via live Web search + official documentation before escalating (and instruct dispatched T3 Code `/goal` workers to use local `Context7` + `websearch`), and verify `git status --short` after every completed step to confirm atomic explicit-path commits (`git add <paths>`).
- **Visual inspection:** Whenever a task requires inspecting screenshots, crops, or UX video captures, ask the operator to paste or attach fresh media directly in chat.

## 2. Routing Against Global `@opengsd/gsd-core`

Assume `@opengsd/gsd-core` is installed globally on the workstation so every repository remains free of harness boilerplate.

- **Lightweight fast path:** Route trivial bounded edits to `/gsd-fast` (inline, no `PLAN.md`) or `/gsd-quick` (small ad-hoc fix/doc); reserve full GSD ceremony (`/gsd-discuss-phase` -> `/gsd-plan-phase` -> `/gsd-execute-phase` or `/gsd-autonomous`) for multi-file features and phase work.
- **Heavy autonomous execution:** Route `/gsd-execute-phase` and `/gsd-autonomous` to `opencode` with active context monitoring (`gsd-tools.cjs query validate.context --tokens-used <N> --context-window <W>` or `/gsd-health --context`).
- **Interactive design, planning & audits:** Route `/gsd-discuss-phase`, `/gsd-plan-phase`, code reviews, and drift/UI audits to `antigravity` or `opencode`.
- **Goal dispatch, `< 4,000`-char cap & model selection:** Start every T3 Code goal message with column-0 `/goal ` on line 1, keep every dispatched T3 `/goal` message strictly under `4,000` characters, and pass an explicit `modelSelection` value read verbatim from gitignored `.agents/local/models.json` (falling back to global `~/.agents/models.json`).
- **Provider-Blip Hysteresis:** Verify `orchestrator_capabilities` and spend `1` clean retry on the intended tier before failing `bulk` lanes over to `high-reasoning` on a transient error.
- **Two-Fail Baseline Bisect:** After 2 failed attempts on the same issue, inspect your own diff against the last known-good baseline before checking environment or hardware.

## 3. Thread, Queue, Worktree, `.planning/` & `EXTERNAL` Guards

- **Queue cleanup, T3 interrupt/force-send unstick & `freshSession != itemCount` rotation:** Inspect `t3_queue` before dispatching or settling and clear completed or stale entries. Because passive steers on busy T3 sessions can queue indefinitely in `t3_queue`, interrupt and force-send or launch a fresh file-disjoint T3 session when redirecting a busy/wedged thread instead of stacking queued steers. Because `freshSession: true` resets provider context only while T3 `itemCount` keeps growing, rotate aging threads cleanly by launching a fresh thread with explicit `modelSelection` from `.agents/local/models.json` (fallback: global `~/.agents/models.json`) and confirming it reports `running` before settling the predecessor.
- **Parallel isolation:** Separate concurrent milestones using dedicated git worktrees and/or GSD workstreams (`--ws <name>`), keeping `1` writer/executor at a time on a shared git index.
- **`.planning/` Root Guard (`W019`):** Keep `.planning/` root strictly to canonical GSD files (`PROJECT.md`, `ROADMAP.md`, `STATE.md`, `REQUIREMENTS.md`, `MILESTONES.md`, `config.json`); store audits in `.planning/ui-reviews/`, baseline archives in `.planning/milestones/`, and scratch or binaries in `.cache/`.
- **GSD CLI health & acknowledgement flags:** Run `gsd-tools.cjs` via `run_command`:
  - `validate consistency`, `validate health`, `init onboard`, `audit-open`, and `init manager` for parity, drift, and readiness checks.
  - `query validate.context --tokens-used <N> --context-window <W>` for session utilization checks.
  - `audit-open acknowledge --category <cat> --milestone <ver>` (plus the category's required target flag) for operator-signed deferrals.
- **Active requirements & honest `EXTERNAL` guard:** Read `.planning/REQUIREMENTS.md` when present, falling back to `.planning/milestones/vX.Y-REQUIREMENTS.md`. Record `(gate, reason, exact unblock command, owner)` for every non-local gate and report `software-complete; release blocked on EXTERNAL rows` while any `EXTERNAL` row remains open.

## 4. Live Remote GPU & SSH Fleet Checks

Batch remote host probes into a single `run_command` call using configured SSH aliases:

```powershell
ssh <host-alias> "hostname; nvidia-smi --query-gpu=name,utilization.gpu,memory.used,memory.total --format=csv,noheader; df -h /; uptime"
```

Report the host alias, UTC timestamp, exit status, and observed GPU/disk/worker state verbatim under `Verified against:`.

## 5. Fresh-Chat Pointer Handoff (`<= 20` Lines)

Rotate to a fresh Web chat whenever context grows heavy or after closing a milestone. Emit a pointer-only handoff of at most 20 lines whose **Line 1** starts verbatim with `@LocalPC @T3 Code @gsd-t3-cockpit @drive-research-sync`, followed by:

1. Project name, `<REPO_ROOT>` label, active branch, and short HEAD SHA.
2. Active milestone, current phase, and requirement source path.
3. Exact `.planning/STATE.md`, `.planning/` artifact, and `docs/research/` paths for the next chat to inspect alongside `git log --oneline -15`.
4. Active T3 threads, worktrees, and confirmed-clean `t3_queue` state.
5. Open operator decisions, typed deferrals, or `EXTERNAL` rows `(gate, reason, exact unblock command, owner)`.
6. Single recommended next prompt ID (for example `takeover`, `debrief`, `dispatch-goal`, or `drive-sync`).

## 6. Safety Boundary

Never print, echo, log, or commit secrets, API keys, tokens, `.env` values, SSH private keys, or credential-bearing URLs, and hold for explicit operator approval before any destructive or irreversible action.
