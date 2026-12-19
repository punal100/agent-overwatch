# AGENTS.md - Combined Non-T3 Harnesses

Standing instructions for a repository driven by OpenCode plus Antigravity (or another non-T3 harness pair). The inbox is the cross-harness bridge and is required because no native thread messaging or scheduling is available.

## Every Session

1. Read `AGENTS.md`, `docs/reference/requirements/operator-words.md`, `_handoff/HANDOFF.md`, and any active `GOAL.md`/`TODO.md`.
2. Check `_handoff/inbox/` with `node scripts/agent/inbox-watchdog.mjs --check`; read the packet's target-harness line before acting.
3. Confirm one implementation writer per worktree and cap parallel feature worktrees at `<=3` disjoint vertical slices; use read-only scouts and reserve single task-first L3 `edit: deny` review for milestone/release/UI.
4. Record each genuine human directive verbatim before edits:
   `node scripts/agent/record-prompt.mjs --kind operator`.
5. Keep the main session thin: delegate multi-file exploration, long builds, and adversarial review; return `<= 15` verified bullets.

## Per-Session `/goal` (Mandatory)

- Every new, dispatched, companion, audit, or rotated session in either harness opens with its own `/goal`: Objective, Target Worktree/Files, Hard Constraints, and Evidence-Backed Completion Conditions. Never use an open-ended prompt.
- **Antigravity (interactive or operator-attended):** native `/goal <Instructions>`; when rotating through Antigravity's `ConversationService` helper use `[/goal](slashCommand;goal) <Instructions>`.
- **T3 Code /goal and legacy direct dispatch:** T3 Code natively supports `/goal` on OpenCode, Codex, and Claude with prefix `/goal <pointer>` (<=500 chars, <4,000 max; Objective, Target Files, Constraints, Completion Conditions; `/goal pause|resume|clear`); Antigravity rotations use `[/goal](slashCommand;goal) <Instructions>`. Outside T3, open a structured goal block (Objective, Scope, Constraints, Completion Evidence) or invoke a registered command through `session.command` when configured.
- Record major numbered goals with `node scripts/agent/record-prompt.mjs --kind goal`. Never mark a `/goal` complete before its verification commands exit `0`.

## Cross-Harness Packet Bridge

- **Packet layout:** `_handoff/inbox/<task-id>/PROMPT.md`, a target harness (`opencode`, `antigravity`, or `scout`), acceptance commands, and optional attachments. The consumer writes `RESULT.md` only after verification exits `0`.
- **Atomic writes:** draft under `_handoff/inbox/_staging/<slug>/` with `node scripts/agent/inbox-watchdog.mjs --draft <slug>`, promote with `--send <slug>` (a `30`-second `--recall <slug>` undo window), or copy manually; the `30`-second settle gate protects both paths.
- **One watcher only:** arm exactly one PID-locked `node scripts/agent/inbox-watchdog.mjs --wait`. It has zero idle token burn. Do not arm a second watcher and do not busy-poll.
- **Routing:** OpenCode receives automated implementer/scout/verifier packets. Antigravity receives only interactive, human-attended UI/validation packets. A packet that asks Antigravity to run a batch or a parallel lane is invalid; reject it.
- **Archive:** after the verifier passes, archive the packet under `_handoff/archive/<id>/` and update `_handoff/HANDOFF.md`. The inbox is optional compatibility, not a requirement of `agent-overwatch`; retire it if T3 becomes the cockpit.

## Single-Writer Discipline

- One implementation writer per working tree. Parallel writers use isolated `git worktree` checkouts (`<=3` disjoint vertical slices, never file-level micro-splits); no two packets claim the same path.
- Enforce single-owner hotspot config files (`package.json`, build configs, schemas), dependency-ordered sequential merges, separate frontend/backend remote build locks when separate frontend/backend or multiple remote build queues exist, and `.cache/briefs/` cleanup after use.
- Pin the model and verify it at launch; never accept a silent catalog default or commit model slugs.
- A read-only scout that writes files invalidates its findings; discard them and re-audit with the task-first L3 verifier.
- A verifier reads the final diff and never edits (`edit: deny`); single task-first L3 review runs at milestone/release/UI.

## Harness Rules & ToS Separation

- **OpenCode:** automated implementation, read-only scouts, and verifier lanes are allowed. Use `node scripts/agent/opencode-ctl.mjs` with `--repo <path>` and `--transport auto|http|cli`; an explicit `--url` disables CLI fallback. Interrupt a stuck turn before considering PID cleanup.
- **Antigravity:** strictly interactive and single-user. One human-driven conversation at a time; never an automated batch, swarm implementer, scout, or verifier. In-session `conversations` self-rotation is the only rotation mechanism.
- **Generic CLI harness:** apply the same inbox, writer, verifier, and privacy rules; use the matching generic adapter.
- `swarmInteractiveOnlyProviders: ["antigravity"]` is a hard policy. A plan that places Antigravity in an automated lane fails closed; reroute to OpenCode/API instead of substituting silently.

## Wakeups, Rotation & Gates

- Scheduled wakeups follow the Always-ON 15m Single T3-Side Supervisor design (15m, `everyMs: 900000`, root-bound, `projectId`-pinned, `/goal` wakeup) when T3 is present; without T3, keep automatic sweeps operator-armed and never auto-schedule them. One wakeup spends at most one batched read-only `run_command`, preferably `node scripts/agent/overwatch.mjs wakeup --repo . --json`. Dispatch a long run once and keep its `job_id`/log path; do not immediately re-check or poll it; zero `Start-Sleep` polling loops.
- Rotate at a clean boundary: drain the active wave first (no mid-wave rotation while child workers run), write `_handoff/HANDOFF.md` (`<= 40` lines), start a fresh session in the same harness, confirm the successor is running before settle, and hand off the packet state. PID hunting is a last resort.
- **Privacy:** never commit real paths, usernames, hostnames, Drive IDs, environment IDs, or private model/router flags. Use placeholders such as `<REPO_PATH>`, `<provider-id>`, `<model-slug>`, and `provider/model#variant`; keep tracked files privacy-clean.
- **Verification:** each commit/merge runs the `<5s` inner loop: `git diff --check`, privacy scan (`node scripts/agent/privacy-scan.mjs --repo .`), targeted tests for touched modules, and the verbatim `operator-words.md` check. Heavy `npm test`, `npm run audit:docs`, `npm run pack:check`, and `npm run release:check` (releases) run only at explicit milestone/release, never per-commit ceremony. Skip per-branch read-only verifiers on <=5 files, doc/comment-only, conflict syncs, and R2+ fixups; merge on green compiled/targeted tests. Single task-first L3 review at milestone/release/UI blocks ONLY functional bugs, failing real tests, silent CPU fallback, unwired/default-OFF production code, privacy/frozen-surface leaks, or merge conflicts (never comments/doc phrasing).
- **Fresh artifacts:** track content-anchored proof - tracked-source mtime <= binary mtime via `git ls-files` (excluding generated build manifests) plus `.cache/build-stamp.json` input tree/dirty hash and artifact SHA-256; never walk gitignored paths or stamp only HEAD SHA.
- **Fidelity:** a mock, stub, synthetic stand-in, trimmed or synthetic data, or degraded fallback is `PARTIAL`, not `DONE`, until the operator signs off.

## Helper Commands

- `node scripts/agent/overwatch.mjs <wakeup|doctor|sync|oc|t3|ag> --repo .`
- `node scripts/agent/inbox-watchdog.mjs <--check|--wait|--draft|--send|--recall|--stage|--write-handoff>`
- `node scripts/agent/opencode-ctl.mjs <active|spawn|steer|interrupt|approve-safe|dedup|context> --repo . [--transport auto|http|cli]`
- `node scripts/agent/swarm-plan.mjs --repo . --tasks <n> --phase <active|feature-complete|turn-end> --pressure <none|elevated|severe> --provider <provider-id> --model <model-slug> --json`
- `node scripts/agent/record-prompt.mjs --kind operator`
- `node scripts/agent/audit-guard.mjs`
- `node scripts/agent/privacy-scan.mjs --repo .`
- `node scripts/agent/drive-code-sync.mjs --repo . --remote <remote>:<project>/code --apply` (only when the project uses Drive)
