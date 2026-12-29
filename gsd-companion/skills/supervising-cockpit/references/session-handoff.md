# Lean Fresh-Chat Handoff & Structured Drive Context Dump

On-demand reference for `supervising-cockpit`. Load strictly when the operator asks to handoff, switch chats, open a fresh session, or save a context dump.

## 1. Pre-Flight Reality Check (1 Compound Read-Only Command)

Gather live verified state via 1 compound read-only `run_command` before writing any handoff file:

- **Git & Worktrees:** `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `git branch --merged`.
- **GSD State & Health:** `.planning/{STATE.md,ROADMAP.md,config.json}`, `.planning/workstreams/`, `VERIFICATION.md` (`status`, `covered_digest`), `WINDOWS.md`, `gsd-tools.cjs query state.validate --strict` (`valid` + `scope`), `validate health`, and `audit-open`.
- **Directives & Checklist:** Active `docs/reference/requirements/operator-words*.md` shards (`< 14 KB`) and permanent `.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`, `<= 16 KB`/shard).
- **Global Fleet & Queues:** Active and settled T3 threads across ALL repos via `t3_thread_list` (full IDs, global frontier count, `750`-item headroom), `t3_queue`, and active schedules.

## 2. Secret-Free 5-File Context Dump (`.cache/handoffs/<YYYY-MM-DD-session-NN>/`)

Create gitignored `.cache/handoffs/<YYYY-MM-DD-session-NN>/` (incrementing `NN` per date from `01`) with 5 focused Markdown files:

| File | Required Contents |
| :--- | :--- |
| `00-index-and-resume.md` | Index linking files `01`-`04`, UTC timestamp, project/repo, branch, short `HEAD` SHA, holds, and `<= 20`-line pointer. |
| `01-git-and-gsd-state.md` | Branch, `HEAD` SHA, working-tree summary, recent commits, workstreams, active phases, `state.validate`, and checklist digest. |
| `02-directives-and-gates.md` | Recent verbatim directives summary, active `operator-words*.md` paths, locked decisions, and open external/operator gates. |
| `03-active-fleet-and-infra.md` | Full untruncated T3 thread IDs (harness, workstream, item count, frontier count), `t3_queue`, worktrees, and schedules. |
| `04-verify-and-next-actions.md` | Separate Automatable (`X/Y`) vs External (`Z`) counts, passing vs failing/stale checks on `HEAD`, and ordered next actions. |

**Mandatory Secret Scrubbing:** Strip or replace raw IPv4/IPv6 addresses, remote ports, private hostnames, personal paths, private keys, API tokens, `.env` values, and credential URLs with placeholders (`<REDACTED_HOST>`, `<REPO_ROOT>`, `<DRIVE_ROOT>`).

## 3. Single-Flight Additive Drive Mirror

Mirror `.cache/handoffs/<YYYY-MM-DD-session-NN>/` additively to `gdrive:Projects/<project>/handoffs/<YYYY-MM-DD-session-NN>/` using `syncing-drive-research`:

1. **Bounded Contention Retry:** Wait for active `rclone` count `0` with up to `3` retries (`10s`, `20s`, `40s`); emit `DEFERRED_CONTENTION` and exit non-zero if busy.
2. **Additive Payload Copy:** Copy all 5 Markdown files via `rclone copy` with `--drive-pacer-min-sleep 100ms --tpslimit=8 --drive-stop-on-upload-limit` and secret excludes (`.env`, `.env.*`, `*.key`, `*.pem`).
3. **Write & Copy `_COMPLETE.json` Last:** After payload copy exits `0`, write `_COMPLETE.json` locally (`project`, `session_id`, `git_head`, `completed_utc`, `file_count: 5`, `scrubbed: true`, `parity_checked: true`) and copy `_COMPLETE.json` alone last.
4. **One-Way Parity & Post-Flight:** Run `rclone check --one-way --size-only` (`0` diffs, exit `0`) and confirm post-flight active `rclone` count equals `0`.

## 4. Ultra-Lean Chat Output (Two-Turn Fresh-Chat Resume)

MCP connectors (`@LocalPC`, `@T3 Code`, or any MCP) activate starting on **Turn 2** of a brand-new Web chat. Open with `Verified against:` (checked paths, short `HEAD` SHA, local/Drive dump paths, parity exit `0`), then print **ONLY** this two-turn handoff:

- **Turn 1 (Context & Project Lock, `<= 20` lines):** Paste the compact pointer starting with `@supervising-cockpit @syncing-drive-research` so the fresh chat binds project scope and dump paths cleanly before Turn-2 MCP activation:

```text
@supervising-cockpit @syncing-drive-research
Project: <project> | Repo: <REPO_ROOT> | Branch: <branch> | HEAD: <short-sha>
Context Dump (Drive): gdrive:Projects/<project>/handoffs/<YYYY-MM-DD-session-NN>/00-index-and-resume.md
Context Dump (Local): .cache/handoffs/<YYYY-MM-DD-session-NN>/00-index-and-resume.md
Status: Automatable Software X/Y | External / Operator Gates: Z
Active T3 Threads (full IDs): <thread-id-list-or-none>
Worktrees / Queue / Schedules: <worktree-summary> | t3_queue: clean | schedules: <state>
Open Operator Decisions / Holds: <decisions-and-holds>
Next Action: <single-next-action>
```

- **Turn 2 (Live MCP Activation):** Send `@LocalPC @T3 Code check status` (or `@LocalPC @T3 Code @supervising-cockpit @syncing-drive-research` to reload and verify live `HEAD` and fleet state once MCP connectors activate on Turn 2).

Keep the Turn-1 block strictly `<= 20` lines so the next chat locks context cleanly on Turn 1 and verifies live state immediately on Turn 2.

## 5. Safety Boundary

Never run destructive Drive commands (`rclone sync`, `rclone delete`, `rclone purge`), commit `.cache/handoffs/` into git, or write raw IPs, private keys, tokens, `.env` values, or credential URLs into handoffs or chat.
