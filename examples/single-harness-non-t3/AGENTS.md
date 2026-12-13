# AGENTS.md — Single Harness Without T3

Standing instructions for a repository driven by one local coding harness without T3 Code. The inbox boilerplate in this file is required because no native thread messaging or scheduling is available.

## Every Session

1. Read `AGENTS.md`, `docs/reference/requirements/operator-words.md`, `_handoff/HANDOFF.md`, and any active `GOAL.md`/`TODO.md` before planning.
2. Check `_handoff/inbox/` with `node scripts/agent/inbox-watchdog.mjs --check`; never assume an empty directory means idle.
3. Keep one implementation writer per working tree. Use read-only scouts and an `edit: deny` verifier.
4. Record each genuine human directive verbatim before edits:
   `node scripts/agent/record-prompt.mjs --kind operator`.
5. Keep the main session thin: delegate multi-file exploration, long builds, and adversarial review; collect `<= 15` verified bullets.

## Per-Session `/goal` (Mandatory)

- Every new, dispatched, companion, audit, or rotated session opens with its own `/goal`: Objective, Target Worktree/Files, Hard Constraints, and Evidence-Backed Completion Conditions. Never use an open-ended prompt.
- **Antigravity (interactive or operator-attended):** native `/goal <Instructions>`; when rotating through Antigravity's `ConversationService` helper use `[/goal](slashCommand;goal) <Instructions>`.
- **OpenCode and other harnesses that do not expand a leading `/goal`:** open with a structured `Session /goal` block (Objective, Scope, Constraints, Completion Evidence), or invoke a registered command through `session.command` when configured.
- Record major numbered goals with `node scripts/agent/record-prompt.mjs --kind goal`. Never mark a `/goal` complete before its verification commands exit `0`.

## Inbox Compatibility Contract

This is the optional compatibility path used because T3 native messaging is absent.

- **Packet layout:** `_handoff/inbox/<task-id>/PROMPT.md` is the task; companion files may carry data; the harness writes `RESULT.md` only after verification exits `0`.
- **Atomic writes:** draft under `_handoff/inbox/_staging/<slug>/` with `node scripts/agent/inbox-watchdog.mjs --draft <slug>`, then promote with `--send <slug>` (a `30`-second `--recall <slug>` undo window). Direct manual copies are supported and protected by the same settle gate.
- **One watcher only:** arm exactly one PID-locked reactive watcher with `node scripts/agent/inbox-watchdog.mjs --wait`. It costs zero idle LLM tokens. Do not arm a second watcher, and do not busy-poll packets in a loop.
- **Settle gate:** a packet must remain unmodified for `minPacketAgeSec` (`30`) seconds before it is ready; blocked `*.tmp`/`*.part` files keep it unready.
- **Consume and archive:** after the verifier passes, archive the packet under `_handoff/archive/<id>/` and update `_handoff/HANDOFF.md`.

If a native messaging path (for example T3 Code) becomes available, stop the watcher and switch to its native thread/schedule path. The inbox remains optional compatibility, not a permanent requirement.

## Writer Discipline

- One writer per worktree. Parallel work runs in isolated `git worktree` checkouts; read-only scouts may run in parallel anywhere.
- Pin the model and verify it at launch. Never let a harness silently fall back to a catalog default.
- A read-only scout that writes files invalidates its findings; discard them and re-audit with the verifier.

## Harness Specifics

- **OpenCode:** use `node scripts/agent/opencode-ctl.mjs` with `--repo <path>` and `--transport auto|http|cli`. `auto` probes HTTP and falls back to `opencode api`; an explicit `--url` or `OPENCODE_SERVER_URL` disables fallback. Interrupt a stuck turn before considering PID cleanup.
- **Antigravity:** strictly interactive and single-user. Run one human-driven conversation at a time, never as an automated batch or swarm implementer/scout, and rely on in-session `conversations` self-rotation only.
- **Generic CLI:** use the generic adapter and the same inbox, writer, verifier, and privacy rules.

## Wakeups, Rotation & Gates

- A scheduled wakeup spends at most one batched read-only `run_command`, preferably `node scripts/agent/overwatch.mjs wakeup --repo . --json`. Dispatch a long run once and keep its `job_id`/log path; do not immediately re-check or poll it.
- Rotate at a clean commit boundary or when the context pressure band turns `RED`: write `_handoff/HANDOFF.md`, start a fresh harness session (or the harness's own rotation), and hand off the packet state. PID hunting is a last resort, never a rotation mechanism.
- **Privacy:** never commit real paths, usernames, hostnames, Drive IDs, environment IDs, or private model/router flags. Use `<REPO_PATH>`, `<provider-id>`, `<model-slug>`, and `provider/model#variant` placeholders.
- **Verification:** `npm test`, `npm run audit:docs`, `node scripts/agent/privacy-scan.mjs --repo .`, and `npm run pack:check`; add `npm run release:check` for a release.
- **Fidelity:** placeholders, mocked services, trimmed datasets, and synthetic fixtures are `PARTIAL`, not `DONE`, until the operator signs off.

## Helper Commands

- `node scripts/agent/overwatch.mjs <wakeup|doctor|sync|oc|t3|ag> --repo .`
- `node scripts/agent/inbox-watchdog.mjs <--check|--wait|--draft|--send|--recall|--stage|--write-handoff>`
- `node scripts/agent/opencode-ctl.mjs <active|spawn|steer|interrupt|approve-safe|dedup|context> --repo . [--transport auto|http|cli]`
- `node scripts/agent/record-prompt.mjs --kind operator`
- `node scripts/agent/audit-guard.mjs`
- `node scripts/agent/privacy-scan.mjs --repo .`
- `node scripts/agent/drive-code-sync.mjs --repo . --remote <remote>:<project>/code --apply` (only when the project uses Drive)
