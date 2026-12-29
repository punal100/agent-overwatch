# handoff-resume — Fresh Web Chat Resume & Lean Pointer Handoff

**When to use:** Starting a fresh Gemini Web chat locked to one project (edit Line 2 in Block A), or pasting Block B as-is to emit a `<= 20`-line pointer before rotating out of a long chat.

### A. Start a Brand-New Project Chat

```text
@LocalPC @T3 Code @supervising-cockpit @syncing-drive-research
Project: [PROJECT_NAME]

Lock this chat exclusively to the Line-2 project and resolve its local repo root and Google Drive mirror from live workspace state. Follow `supervising-cockpit` and `syncing-drive-research`.

Run 1 compound read-only shell command via `run_command` to verify live state:
1. Git, rules & checklist: `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, and `.agents/local/checklist.md` (`<= 16 KB`/shard, permanent preferences only).
2. GSD state & health: `gsd-tools runtime-identity`, `.planning/{STATE.md,ROADMAP.md,config.json}`, `.planning/workstreams/`, `VERIFICATION.md`, `state.validate --strict`, `validate health`, and `audit-open`.
3. Directives, research & Drive: active `docs/reference/requirements/operator-words*.md` shards, `docs/research/README.md`, and read-only Drive parity when `rclone` count is `0`.
4. Global fleet & models: `t3_thread_list` across ALL active repos (full IDs, global frontier cap, `750`-item headroom), `t3_queue`, active schedules, and `.agents/local/models.json`.

Open with `Verified against:` (checked paths, commands, full thread IDs, short `HEAD` SHA). Report Automatable Software progress separately from External / Operator Gates, listing verified gaps before wins and one recommended next action.

Done when: live repo, GSD health, checklist role split, global fleet, separate gate counts, and one next action appear under `Verified against:`.
```

### B. Rotate Out of a Long Chat

```text
@supervising-cockpit @syncing-drive-research

Assume the locked project and its Google Drive mirror. Verify live state against `HEAD`, `git status --short`, `git log --oneline -15`, `.planning/STATE.md`, and `.agents/local/checklist.md` before emitting the handoff.

Open with `Verified against:` (checked paths, commands, short `HEAD` SHA), then emit strictly a `<= 20`-line copy-paste starter for a new Web chat. Start Line 1 with Block A's mentions and set Line 2 to `Project:` for the locked repo.

Include compact pointers only:
- Locked project name, repo root label, branch, and short `HEAD` SHA.
- Active milestone, phase, active `operator-words*.md` shard paths, `.planning/STATE.md`, `.agents/local/checklist.md`, and `docs/research/`.
- Active T3 thread IDs (full untruncated IDs), worktrees, `t3_queue` state, and active schedules.
- Open verified gaps, Automatable vs External gate counts, open operator holds, and one single next action.

Done when: a verified, ready-to-paste `<= 20`-line pointer handoff appears under `Verified against:`.
```
