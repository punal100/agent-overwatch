# Repository Instructions for Coding Agents

Standing instructions for local coding agents across any harness (OpenCode, Antigravity, Claude Code, Codex CLI, Kilo, Cursor, etc.). Keep this root file concise so every turn stays lean.

## Every Session, in Order

1. Read `docs/reference/requirements/operator-words.md` **first** (Rank-1 authority: verbatim human operator directives outrank code, comments, and older docs).
2. Read `docs/progress/GOAL.md`, `docs/progress/TODO.md`, and `_handoff/HANDOFF.md` (if rotating in from a previous session).
3. Check `_handoff/inbox/` before starting work and before idling. During unattended runs, keep **one** singular reactive watcher armed via `node scripts/agent/inbox-watchdog.mjs --wait` (PID-locked, zero idle token burn). Archive finished packets to `_handoff/archive/<id>/` with `RESULT.md` **only** after all verification commands exit `0`.
4. **Script-first context discipline:** Never dump whole large files into context:
   - `node scripts/agent/query-reqs.mjs <topic>` — ranked requirement & operator-quote search
   - `node scripts/agent/code-outline.mjs <file | --tokens-check>` — exact `start..end` symbol line ranges before bounded reads
   - `node scripts/agent/record-prompt.mjs --kind <operator|goal>` — record verbatim prompts (`< 15 KB` active cap with auto-archiving)
   - `node scripts/agent/inbox-watchdog.mjs <--check|--wait|--draft|--send|--recall|--stage|--write-handoff>` — reactive inbox (with `_staging/` workspace & `30s` settle queue) & rotation handoff helper
   - `node scripts/agent/audit-guard.mjs [--staged] [--strict-diff]` — doc links, `< 15 KB` cap, leak/encoding check, and diff hygiene
5. Protect the OS drive: keep system-drive free space `>= 25 GiB`, redirect heavy `TEMP`/`TMP`/build caches to gitignored scratch directories on the project data drive, and never delete OS-drive files without operator permission.

## Thin-Coordinator Subagent Delegation & Session Rotation

- **Main session = Thin Coordinator:** Never perform bulk multi-file reads (`> 2` files), large edits, or noisy build/test debug loops directly in the main context window.
  - **Scout / Research subagents** (`2–4` in parallel, read-only): map symbols and verify primary docs/forums (1-strike anti-guessing gate: research upstream docs whenever an attempt fails once).
  - **Implementer subagent** (**strictly `1` writer at a time** per working tree unless isolated in separate `git worktree` directories): implements one single-concern slice with tests and returns `<= 15` bullets.
  - **Verifier subagent** (adversarial read-only, no file edits): independently checks `git diff`, requirement rows, and test outputs before marking a step `review` or `done`.
- **Proactive rotation (`1.5–3h` / goal complete / `~200K` tokens):** Before auto-compaction fires — or after `2` failed strikes / rule drift — stop at a clean atomic commit boundary, write a `~35`-line `_handoff/HANDOFF.md` (`node scripts/agent/inbox-watchdog.mjs --write-handoff`), and rotate to a fresh session. On Antigravity Desktop, always rotate via `.agents/antigravity-self-rotate.ps1` (or `.sh`) using `[/goal](slashCommand;goal) <Instructions>` wire syntax — never raw `CreateConversation` calls with plain `/goal`.

## Atomic Commits

- One concern per commit (`<REQ-ID> <imperative>`, `<= 72` chars, present tense, code + test together, `audit-guard.mjs` green). Never report an unrun check as passing.
