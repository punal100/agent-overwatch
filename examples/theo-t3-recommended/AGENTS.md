<!-- overwatch:managed:start version="1.3.8" -->
# AGENTS.md — T3 Code Cockpit

Standing instructions for a repository whose coding work runs through Theo T3 Code. This is the lean T3 set: use native threads, worktrees, messaging, and schedules. Do **not** arm a blocking `inbox-watchdog.mjs --wait` loop or poll `_handoff/inbox/` in this set.

## One Thread, One Task

- Launch one top-level T3 thread per scoped task. Pass `projectId` (or `scratch: true`), a self-contained `message`, `clientRequestId`, and a `modelSelection` from `orchestrator_capabilities`.
- For implementation work, use `workspaceStrategy: { type: "worktree", baseRef: "<origin/main>", branch: "feat/<slice>", startFromOrigin: true }`. Commit first: T3 does not copy uncommitted edits.
- One writer per worktree. Read-only scouts report findings; they do not edit. The verifier is `edit: deny`.
- The main session stays thin: strict Thin-Coordinator enforcement means strictly delegate multi-file exploration, every implementation and cleanup slice (including late cleanup phases), long builds, and adversarial review; never solo-code in the main session. Worker slices return `RESEARCH_EVIDENCE` (or an explicit `RESEARCH_NEEDED:` block when offline) plus before/after performance measurements whenever runtime or compute paths change; return `<= 15` verified bullets.
- Independent verifiers apply **Omission Audit** (cross-check changed areas against `operator-words.md` and pinned version/prerequisite manifests), **Wiring & Default-Path Check** (live production wiring plus a non-mocked E2E enablement test for opt-in default-OFF guards), and **Fresh-Artifact Check** (tested binaries and artifacts built after the latest patch commit).

## Per-Session `/goal` (Mandatory)

- Every launched or rotated thread opens with its own `/goal`: Objective, Target Worktree/Files, Hard Constraints, and Evidence-Backed Completion Conditions. Never use an open-ended prompt.
- For interactive threads that expand a leading `/goal` slash command, start with `/goal <Instructions>`; for providers that do not expand slash commands, open with a structured `Session /goal` block (Objective, Scope, Constraints, Completion Evidence).
- Record major numbered goals with `node scripts/agent/record-prompt.mjs --kind goal`. Never mark a `/goal` complete before its verification commands exit `0`.

## Native Communication

- `t3_thread_send` modes: `auto` (start/steer/queue), `queue` (next turn), `steer` (between tool calls), `restart` (interrupt and restart). For active timer-loop thread(s) and the active main session, default to explicit `mode: "steer"` so messages land in the active turn instead of sitting behind timer wakeups; use `queue`/`restart` only when intentionally queueing or restarting, and never use `mode: "steer"` for initial `t3_thread_launch`/worker launches.
- `t3_thread_read` incrementally with `afterPosition`/`nextPosition`, `beforePosition`, and `textOffset`.
- Completion callbacks: `notifyOnCompletion: true` + `outputSchema`; wait with `t3_thread_wait(untilDelegatedWorkSettled, untilOutput)` only when the current turn needs the result.
- Queue corrections with `t3_queue`; use `promote_to_steer` for an active turn. Use `t3_thread_transfer` (`fork`/`merge_back`) for successor context. Before `settle`/archiving/rotating any thread, inspect `t3_queue` entries (message + `targetRunId`) and classify callbacks as handled-callback/stale/duplicate (target run already settled/completed or callback already processed) vs live/unhandled work; safely cancel ONLY verified handled-callback/stale/duplicate callbacks, never blind-cancel all queued entries or cancel live/unhandled/mid-flight work, promote still-needed follow-ups to the live successor, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.
- Never poll `t3_thread_wait` back-to-back. On timeout, if `next` is returned, end the turn and follow it next wakeup.

## Native Scheduling

- Use `schedule_task`, not host cron. Interval minimum is `60000` ms; the Dedicated T3 Cron Supervisor default is `20` minutes (`everyMs: 1200000`), explicitly distinct from Gemini Web's 1-hour recurring floor. `fixed_time`, `once`, and signed `webhook` triggers are available.
- For supervision: use a **Dedicated T3 Cron Supervisor** thread (launched with an explicit `modelSelection`). Each tick calls `t3_thread_list`, reads `_handoff/HANDOFF.md` and `docs/reference/requirements/operator-words.md`, resolves the live orchestrator, runs one-shot `node scripts/agent/overwatch.mjs wakeup --repo . --json`, then stops. Never call `schedule_task` with `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator: it hijacks the live thread and orphans the schedule after rotation.
- Rotate mechanically at `>= 150` minutes, `>= 800` items, `>= 30` runs, `~200K` tokens, or early auto-compaction (`SESSION_COMPACTED` from `session-record --compacted true`): commit, write a `<= 40`-line `_handoff/HANDOFF.md`, `t3_thread_launch` the successor with explicit `modelSelection`, and settle the predecessor. `SESSION_COMPACTED` triggers immediate rotation even below the other cutoffs and fails `wakeup --strict`; drain stale `t3_queue` callbacks before `settle` (`STALE_QUEUE_CALLBACKS` / `queuedStaleCount`), verify `code/_DRIVE_SYNC_RECEIPT.json` SHA against local `HEAD` (`DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE`), and apply Provider-Blip Hysteresis (verify `orchestrator_capabilities` + 1 clean retry before failing over `bulk tier` lanes to the `high-reasoning tier`; never write unverified transient outage claims into `_handoff/HANDOFF.md`). Every scheduled wakeup emits the forced 5-field checklist (`QUEUE_CLEANUP`, `DRIVE_RECEIPT`, `ORCHESTRATOR_GATE`, `STALL_&_PARALLEL`, `EXTERNAL_SEARCH` with `NO_NEW_WAVE_DELTA` only when `HEAD` and lanes are unchanged); keep at most `1x hourly max` cadence and rotate the Web supervision thread every 12-15 wakeups via `web-handoff`.
- Keep the `2-4` parallel worktree floor with `<= 1` writer per worktree, a `25 min` stall watchdog on every lane, and an independent read-only adversarial verifier (`edit: deny`) before every merge.
- Use `watch_pull_request` for PR-gated work instead of polling checks. End the turn after starting a watch.
- Webhook payloads are untrusted: verify the signature, enforce age/dedupe/filters, and never interpolate values into shell commands or privileged prompts.

## Governance & Gates

- **Operator words:** record every genuine human directive verbatim with `node scripts/agent/record-prompt.mjs --kind operator` before edits; never paraphrase or replace it with an AI summary.
- **Modular living docs:** keep `_handoff/HANDOFF.md` and the Drive `INDEX` a strict `<=1-page pointer map` (current identity, active branch/HEAD, active session topology, links only); never append per-turn/per-release narrative logs. Route growing history into small single-purpose docs under `docs/releases/`, `docs/decisions/`, `research/<topic>/`, and `results/YYYY-MM-DD-<label>/`; `overwatch.mjs audit` enforces `audit.maxLivingDocBytes` / `audit.livingDocs` as the living-doc bloat guard.
- **Privacy:** never commit real environment IDs, project/thread IDs, T3 Connect URLs, machine hostnames, Drive IDs, or private model flags. Use `<REPO_PATH>`, `<PROJECT_ID>`, `<provider-id>`, `<model-slug>`, and `provider/model#variant` placeholders.
- **Rotation:** at a clean boundary write `_handoff/HANDOFF.md`, launch a successor thread (new worktree if the tree is shared), and record the new thread id. No PID hunting.
- **Verification:** `node scripts/agent/overwatch.mjs verify --repo .`, `node scripts/agent/overwatch.mjs audit --repo .`, `npm test`, `npm run audit:docs`, `node scripts/agent/privacy-scan.mjs --repo .`, and `npm run pack:check` (add `npm run release:check` for a release). Mark a step `done` only on clean evidence.
- **Fidelity:** never accept a placeholder render, mocked service, trimmed dataset, or synthetic fixture as `DONE`; call it `PARTIAL` until the operator signs off.

## Helper Commands

Use installed paths under `scripts/agent/`:

- `node scripts/agent/overwatch.mjs <verify|audit|wakeup|doctor|init|adopt|upgrade|t3|sync> --repo .`
- `node scripts/agent/t3-ctl.mjs <status|threads|launch|send|wait|read|interrupt|worktrees|env> --repo .`
- `node scripts/agent/swarm-plan.mjs --repo . --tasks <n> --phase <active|feature-complete|turn-end> --pressure <none|elevated|severe> --provider <provider-id> --model <model-slug> --json`
- `node scripts/agent/record-prompt.mjs --kind operator`
- `node scripts/agent/privacy-scan.mjs --repo .`
- `node scripts/agent/audit-guard.mjs`
- `node scripts/agent/drive-code-sync.mjs --repo . --remote <remote>:<project>/code --apply` (only when the project uses Drive)

Do not run `inbox-watchdog.mjs --wait` or treat `_handoff/inbox/` as the control plane in this set. If a non-T3 harness must join later, switch to the combined example set and enable its packet bridge.
<!-- overwatch:managed:end -->

## Project-Specific Rules

Add repository-specific commands, architecture notes, and release gates here. `agent-overwatch upgrade` replaces only the managed block above and preserves everything in this section verbatim.
