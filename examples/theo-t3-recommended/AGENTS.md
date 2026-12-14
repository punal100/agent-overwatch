<!-- overwatch:managed:start version="1.3.5" -->
# AGENTS.md — T3 Code Cockpit

Standing instructions for a repository whose coding work runs through Theo T3 Code. This is the lean T3 set: use native threads, worktrees, messaging, and schedules. Do **not** arm a blocking `inbox-watchdog.mjs --wait` loop or poll `_handoff/inbox/` in this set.

## One Thread, One Task

- Launch one top-level T3 thread per scoped task. Pass `projectId` (or `scratch: true`), a self-contained `message`, `clientRequestId`, and a `modelSelection` from `orchestrator_capabilities`.
- For implementation work, use `workspaceStrategy: { type: "worktree", baseRef: "<origin/main>", branch: "feat/<slice>", startFromOrigin: true }`. Commit first: T3 does not copy uncommitted edits.
- One writer per worktree. Read-only scouts report findings; they do not edit. The verifier is `edit: deny`.
- The main session stays thin: delegate multi-file exploration, long builds, and adversarial review; return `<= 15` verified bullets.

## Per-Session `/goal` (Mandatory)

- Every launched or rotated thread opens with its own `/goal`: Objective, Target Worktree/Files, Hard Constraints, and Evidence-Backed Completion Conditions. Never use an open-ended prompt.
- For interactive threads that expand a leading `/goal` slash command, start with `/goal <Instructions>`; for providers that do not expand slash commands, open with a structured `Session /goal` block (Objective, Scope, Constraints, Completion Evidence).
- Record major numbered goals with `node scripts/agent/record-prompt.mjs --kind goal`. Never mark a `/goal` complete before its verification commands exit `0`.

## Native Communication

- `t3_thread_send` modes: `auto` (start/steer/queue), `queue` (next turn), `steer` (between tool calls), `restart` (interrupt and restart).
- `t3_thread_read` incrementally with `afterPosition`/`nextPosition`, `beforePosition`, and `textOffset`.
- Completion callbacks: `notifyOnCompletion: true` + `outputSchema`; wait with `t3_thread_wait(untilDelegatedWorkSettled, untilOutput)` only when the current turn needs the result.
- Queue corrections with `t3_queue`; use `promote_to_steer` for an active turn. Use `t3_thread_transfer` (`fork`/`merge_back`) for successor context.
- Never poll `t3_thread_wait` back-to-back. On timeout, if `next` is returned, end the turn and follow it next wakeup.

## Native Scheduling

- Use `schedule_task`, not host cron. Interval minimum is `60000` ms; the Dedicated T3 Cron Supervisor default is `20` minutes (`everyMs: 1200000`), explicitly distinct from Gemini Web's 1-hour recurring floor. `fixed_time`, `once`, and signed `webhook` triggers are available.
- For supervision: use a **Dedicated T3 Cron Supervisor** thread (launched with an explicit `modelSelection`). Each tick calls `t3_thread_list`, reads `_handoff/HANDOFF.md` and `docs/reference/requirements/operator-words.md`, resolves the live orchestrator, runs one-shot `node scripts/agent/overwatch.mjs wakeup --repo . --json`, then stops. Never call `schedule_task` with `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator: it hijacks the live thread and orphans the schedule after rotation.
- Rotate mechanically at `>= 150` minutes, `>= 800` items, `>= 30` runs, or `~200K` tokens: commit, write a `<= 40`-line `_handoff/HANDOFF.md`, `t3_thread_launch` the successor with explicit `modelSelection`, and settle the predecessor.
- Keep the `2-4` parallel worktree floor with `<= 1` writer per worktree, a `25 min` stall watchdog on every lane, and an independent read-only adversarial verifier (`edit: deny`) before every merge.
- Use `watch_pull_request` for PR-gated work instead of polling checks. End the turn after starting a watch.
- Webhook payloads are untrusted: verify the signature, enforce age/dedupe/filters, and never interpolate values into shell commands or privileged prompts.

## Governance & Gates

- **Operator words:** record every genuine human directive verbatim with `node scripts/agent/record-prompt.mjs --kind operator` before edits; never paraphrase or replace it with an AI summary.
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
