---
name: gsd-t3-cockpit
description: Steer parallel local OpenCode and Antigravity sessions running global @opengsd/gsd-core inside T3 Code from a Web supervisor over a 2-tool remote MCP bridge.
---

# GSD T3 Cockpit

## 1. Remote MCP 2-Tool Surface & Thin-Coordinator Isolation

Operate cleanly through the 2 available remote workstation tools:

- **`run_command`:** Run batched Windows PowerShell 5.1 inspection, GSD CLI queries, git status/log/worktree checks, queue hygiene, and SSH/GPU probes. Chain statements with `;` and check `$LASTEXITCODE`.
- **`write_file`:** Write scoped planning briefs, handoff notes, or markdown reports to explicit paths.
- **Thin-Coordinator isolation & cap ledger:** Keep bulk source reads, full diffs, and raw command logs inside subagents or T3 workers returning compact `<= 20`-line summaries; resume every cold start strictly from `.planning/STATE.md` + `git log --oneline -15`; on a tool-call cap, emit an exact mutation ledger of already-executed actions.
- **Self-reliant resolution & per-step Git check:** Resolve Web-side technical questions via live Web search + official documentation before escalating (instruct dispatched T3 Code `/goal` workers to use local `Context7` -> official docs -> `websearch`), and verify `git status --short` after every step for explicit-path commits (`git add <paths>`).
- **Visual inspection:** Whenever a task requires inspecting screenshots, crops, or UX video captures, ask the operator to paste or attach fresh media directly in chat.

## 2. Routing Against Global `@opengsd/gsd-core`

Assume `@opengsd/gsd-core` is installed globally on the workstation so every repository stays free of harness boilerplate.

- **Repo grounding & lightweight fast path:** Ground every turn in repo `AGENTS.md`, gitignored `.agents/local/checklist.md`, and formal `@opengsd/gsd-core` entry points inside owning `/gsd-workstreams` (routing approved plans via `approve-exec`). Route trivial bounded edits to `/gsd-fast` (inline, no `PLAN.md`) or `/gsd-quick` (small ad-hoc fix/doc); reserve full GSD ceremony (`/gsd-discuss-phase` -> `/gsd-plan-phase` -> `/gsd-execute-phase` or `/gsd-autonomous`) for multi-file features and phase work.
- **Heavy execution & audits:** Route `/gsd-execute-phase`, `/gsd-autonomous`, and `goal-research-exp` to `opencode` with active context monitoring (`gsd-tools.cjs query validate.context --tokens-used <N> --context-window <W>` or `/gsd-health --context`); route planning, reviews, and drift/UI audits to `antigravity` or `opencode`.
- **Goal dispatch, `< 4,000`-char cap & model selection:** Start every T3 Code goal message with column-0 `/goal ` on Line 1, keep every dispatched T3 `/goal` message strictly under `4,000` characters (`<= 3,600` checked cap), and pass an explicit `modelSelection` read verbatim from gitignored `.agents/local/models.json` (fallback: global `~/.agents/models.json`).
- **Provider-Blip Hysteresis & Two-Fail Bisect:** Verify `orchestrator_capabilities` and spend `1` clean retry on the intended tier before failing `bulk` lanes over to `high-reasoning`; after 2 failed attempts on one issue, bisect your own diff against the last known-good baseline first.
- **Regression isolation (`/gsd-debug` + `git bisect`):** Route reproducible bugs and regressions to `/gsd-debug` paired with `git bisect` against the last known-good commit to isolate the exact root-cause change before patching.
- **Test graduation, runner wiring & hygiene sweeps:** Confine `.cache/` strictly to transient scratch, graduate reusable test/proof/parity/audit scripts into tracked `tests/` wired into primary runners and CI, and route `.cache/` script buildup or unwired `tests/*` to `test-cache-audit`, repo-wide dead-code/shadow sweeps to `code-cleanup`, and clean-room cold-start audits to `fresh-pc-readiness`.
- **GSD frontmatter, `fails_when` & config-drift checks:** Verify every `VERIFICATION.md` carries valid YAML `status:` frontmatter (`passed`, `gaps_found`, or `human_needed`; route `stale`/`human_needed` to `/gsd-verify-work` and `missing` to `/gsd-execute-phase`), verify automated verify commands declare `fails_when` (`check verify-failure-directions`), verify `state.validate --strict` returns BOTH `valid === true` AND `scope === "complete"`, and confirm `npx @opengsd/gsd-core@latest --opencode --global` (or `/gsd-update`) was re-run after editing `model_overrides` in `.planning/config.json`.

## 3. Parallel Workstream Fleet Topology & Zero-Idle Compute Rule

Default to parallel `/gsd-workstreams` + isolated T3 worktrees (`10-20` concurrent disjoint tracks when parallelizable) instead of single-session monoliths:

- **Main-first workstream setup:** Split large phases via `/gsd-mvp-phase` and `--chunked`; pre-create `/gsd-workstreams` (`--ws <stream>`) on `main` before forking 1 isolated T3 worktree per stream.
- **Flat-to-workstreams conversion (`workstream-split` / `goal-workstream-split`):** When a repo already has planned flat `.planning/phases/`, run `/gsd-manager --analyze-deps` (3-dimension overlap) + `/gsd-phase`/`/gsd-mvp-phase` first, settle flat worktrees, migrate via `gsd-tools.cjs query workstream.create <first> --migrate-name <orig>` (keep `none` code-reserved and `milestones` reserved by convention; use `/gsd-workspace --new` for separate multi-repo `.planning/` roots), move phases with `git mv` preserving original `NN` numbers and in-flight `SUMMARY.md`/`VERIFICATION.md`/`*-RECEIPT.md` (leaving root `ui-reviews/`, `onboarding/`, `research-exp/` untouched; keeping root-only `hooks.context_*` in root `config.json`), arm outer `.planning/.gsd-allow-shrink` ONLY before a `>60%` shrink of `>= 40`-line `ROADMAP.md`/`STATE.md` and delete it if unconsumed (`0` `W019`), clear `.planning/active-workstream` via `workstream.set --clear`, and validate every stream (`ambiguous_matches` = `0`, `state.validate --strict` with `valid === true` AND `scope === "complete"`, `validate.consistency`, `validate.health`, `workstream.progress`) before fanning out `N` isolated worktrees.
- **Strict stream pinning:** Gitignore `.planning/active-workstream`; pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws <stream>`; assign disjoint phase-number bands per stream; keep root `.planning/{PROJECT.md,STATE.md,config.json}` Coordinator-owned (`workflow.use_worktrees: false`; stream overrides in `.planning/workstreams/<stream>/config.json`; pass `--no-transition` or keep root `PROJECT.md` untouched on parallel branches; run `workstream.complete` on `main` after merge).
- **Lightweight LocalPC, VM failover & zero-idle compute:** Keep LocalPC lightweight by offloading heavy builds, sweeps, Python loops, and Playwright suites to remote VMs so T3 subagents stay responsive. Keep remote GPUs (`< 5%` SM -> dispatch queued work) and iterative `--ws exp-<topic>` R&D workstreams active concurrently alongside main tracks; fail over and bootstrap missing tools on an available idle VM when a primary host is offline rather than stalling multi-hour sweeps; confine scratch strictly to repo `.cache/`, and pass explicit root-repo path pointers whenever worktrees read gitignored `.agents/local/{models.json,checklist.md,ingest/}`.

## 4. Immediate Thread Settling, Queue, Rotation & `.planning/` Guards

- **Settle completed/rotated AI threads promptly:** Inventory completed, done, and rotated AI threads using full untruncated thread IDs (preserving operator-owned threads untouched), drain completed/stale `t3_queue` items, settle/archive verified completed AI threads promptly, and prune cleanly merged `W027` worktrees while preserving active worktrees.
- **Unsticking & rotation (`freshSession != itemCount`):** Because passive steers on busy T3 sessions can queue indefinitely in `t3_queue`, interrupt and force-send or launch a fresh file-disjoint T3 session when redirecting a busy/wedged thread instead of stacking queued steers. Because `freshSession: true` resets provider context only while T3 `itemCount` keeps growing, rotate aging threads cleanly by spawning a fresh successor with explicit `modelSelection` and confirming `running` before settling the predecessor. Keep rotated scheduled prompts strictly `< 3,500` characters pointing to disk state.
- **`.planning/` Root Guard (`W019`) & GSD CLI health:** Keep `.planning/` root strictly to canonical GSD files (`PROJECT.md`, `ROADMAP.md`, `STATE.md`, `REQUIREMENTS.md`, `MILESTONES.md`, `config.json`); store audits in `.planning/ui-reviews/`, archives in `.planning/milestones/`, and scratch/binaries in `.cache/`. Run `gsd-tools.cjs` (`validate consistency`, `validate health`, `init onboard`, `audit-open`, `init manager`, `query validate.context --tokens-used <N> --context-window <W>`, `audit-open acknowledge --category <cat> --milestone <ver>` + target flag).
- **Active requirements & honest `EXTERNAL` guard:** Read `.planning/REQUIREMENTS.md` when present, falling back to `.planning/milestones/vX.Y-REQUIREMENTS.md`. Record `(gate, reason, exact unblock command, owner)` for every non-local gate and report `software-complete; release blocked on EXTERNAL rows` while any `EXTERNAL` row remains open.

## 5. Live Remote GPU & SSH Fleet Checks

Batch remote host probes into a single `run_command` call checking utilization, live compute PIDs, all `/tmp/*gpu*.lock` files across sibling projects, disk, and uptime:

```powershell
ssh <host-alias> "hostname; nvidia-smi --query-gpu=name,utilization.gpu,memory.used,memory.total --format=csv,noheader; nvidia-smi --query-compute-apps=pid,process_name,used_memory --format=csv,noheader; ls -la /tmp/*gpu*.lock 2>/dev/null; df -h /; uptime"
```

Report host alias, UTC timestamp, exit status, and observed GPU/PID/lock/disk state verbatim under `Verified against:`.

## 6. Fresh-Chat Pointer Handoff (`<= 20` Lines)

Rotate to a fresh Web chat whenever context grows heavy or after closing a milestone. Emit a `<= 20`-line pointer handoff whose **Line 1** starts verbatim with `@LocalPC @T3 Code @gsd-t3-cockpit @drive-research-sync`, listing: (1) project, `<REPO_ROOT>` label, branch, short HEAD SHA; (2) milestone, phase, active requirement path; (3) `.planning/STATE.md`, `.planning/`, and `docs/research/` paths + `git log --oneline -15`; (4) active workstreams, T3 thread IDs, worktrees, clean `t3_queue`; (5) open operator decisions, typed deferrals, `EXTERNAL` rows; (6) single next prompt ID.

## 7. Safety Boundary

Never print, echo, log, or commit secrets, API keys, tokens, `.env` values, SSH private keys, or credential-bearing URLs, and hold for explicit operator approval before any destructive or irreversible action.
