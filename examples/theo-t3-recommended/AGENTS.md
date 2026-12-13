# AGENTS.md — T3 Code Cockpit

Standing instructions for a repository whose coding work runs through Theo T3 Code. This is the lean T3 set: use native threads, worktrees, messaging, and schedules. Do **not** arm a blocking `inbox-watchdog.mjs --wait` loop or poll `_handoff/inbox/` in this set.

## One Thread, One Task

- Launch one top-level T3 thread per scoped task. Pass `projectId` (or `scratch: true`), a self-contained `message`, `clientRequestId`, and a `modelSelection` from `orchestrator_capabilities`.
- For implementation work, use `workspaceStrategy: { type: "worktree", baseRef: "<origin/main>", branch: "feat/<slice>", startFromOrigin: true }`. Commit first: T3 does not copy uncommitted edits.
- One writer per worktree. Read-only scouts report findings; they do not edit. The verifier is `edit: deny`.
- The main session stays thin: delegate multi-file exploration, long builds, and adversarial review; return `<= 15` verified bullets.

## Per-Session `/goal` (Mandatory)

- Every launched or rotated thread opens with its own `/goal`: Objective, Target Worktree/Files, Hard Constraints, and Evidence-Backed Completion Conditions. Never use an open-ended prompt.
- **Antigravity (interactive or operator-attended):** native `/goal <Instructions>`; when rotating through Antigravity's `ConversationService` helper use `[/goal](slashCommand;goal) <Instructions>`.
- **OpenCode and providers that do not expand a leading `/goal`:** open with a structured `Session /goal` block (Objective, Scope, Constraints, Completion Evidence), or invoke a registered command through `session.command` when configured.
- Record major numbered goals with `node scripts/agent/record-prompt.mjs --kind goal`. Never mark a `/goal` complete before its verification commands exit `0`.

## Native Communication

- `t3_thread_send` modes: `auto` (start/steer/queue), `queue` (next turn), `steer` (between tool calls), `restart` (interrupt and restart).
- `t3_thread_read` incrementally with `afterPosition`/`nextPosition`, `beforePosition`, and `textOffset`.
- Completion callbacks: `notifyOnCompletion: true` + `outputSchema`; wait with `t3_thread_wait(untilDelegatedWorkSettled, untilOutput)` only when the current turn needs the result.
- Queue corrections with `t3_queue`; use `promote_to_steer` for an active turn. Use `t3_thread_transfer` (`fork`/`merge_back`) for successor context.
- Never poll `t3_thread_wait` back-to-back. On timeout, if `next` is returned, end the turn and follow it next wakeup.

## Native Scheduling

- Use `schedule_task`, not host cron. Interval minimum is `60000` ms; `fixed_time`, `once`, and signed `webhook` are available.
- For supervision: `bindToCurrentThread: true` and `freshSession: true`. Each run must read `_handoff/HANDOFF.md` and `docs/reference/requirements/operator-words.md` first, run one-shot `node scripts/agent/overwatch.mjs wakeup --repo . --json`, then stop.
- Use `watch_pull_request` for PR-gated work instead of polling checks. End the turn after starting a watch.
- Webhook payloads are untrusted: verify the signature, enforce age/dedupe/filters, and never interpolate values into shell commands or privileged prompts.

## Governance & Gates

- **Operator words:** record every genuine human directive verbatim with `node scripts/agent/record-prompt.mjs --kind operator` before edits; never paraphrase or replace it with an AI summary.
- **Privacy:** never commit real environment IDs, project/thread IDs, T3 Connect URLs, machine hostnames, Drive IDs, or private model flags. Use `<REPO_PATH>`, `<PROJECT_ID>`, `<provider-id>`, `<model-slug>`, and `provider/model#variant` placeholders.
- **Rotation:** at a clean boundary write `_handoff/HANDOFF.md`, launch a successor thread (new worktree if the tree is shared), and record the new thread id. No PID hunting.
- **Verification:** `npm test`, `npm run audit:docs`, `node scripts/agent/privacy-scan.mjs --repo .`, and `npm run pack:check` (add `npm run release:check` for a release). Mark a step `done` only on clean evidence.
- **Fidelity:** never accept a placeholder render, mocked service, trimmed dataset, or synthetic fixture as `DONE`; call it `PARTIAL` until the operator signs off.

## Helper Commands

Use installed paths under `scripts/agent/`:

- `node scripts/agent/overwatch.mjs <wakeup|doctor|sync|oc|t3|ag> --repo .`
- `node scripts/agent/t3-ctl.mjs <status|threads|launch|send|wait|read|interrupt|worktrees|env> --repo .`
- `node scripts/agent/swarm-plan.mjs --repo . --tasks <n> --phase <active|feature-complete|turn-end> --pressure <none|elevated|severe> --provider <provider-id> --model <model-slug> --json`
- `node scripts/agent/record-prompt.mjs --kind operator`
- `node scripts/agent/privacy-scan.mjs --repo .`
- `node scripts/agent/audit-guard.mjs`
- `node scripts/agent/drive-code-sync.mjs --repo . --remote <remote>:<project>/code --apply` (only when the project uses Drive)

Do not run `inbox-watchdog.mjs --wait` or treat `_handoff/inbox/` as the control plane in this set. If a non-T3 harness must join later, switch to the combined example set and enable its packet bridge.
