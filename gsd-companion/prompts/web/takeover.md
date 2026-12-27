# takeover — Fresh Web Chat Takeover & Pointer Handoff

**When to use:** Starting a brand-new Gemini Web supervisor chat (edit only Line 2 `Project:` in Block A), or pasting Block B as-is to emit a `<= 20`-line pointer handoff before rotating out of a long chat.

### A. Start a Brand-New Project Chat

```text
@LocalPC @T3 Code @gsd-t3-cockpit @drive-research-sync
Project: [PROJECT_NAME]

Lock this chat exclusively to the project named on Line 2, resolving its local repo root and Google Drive mirror from live workspace state.
Resume strictly from live disk truth using Thin-Coordinator isolation, keeping bulk source reads, full diffs, and raw logs inside subagents or T3 workers returning compact `<= 20`-line summaries.

Run one batched Windows PowerShell 5.1 read-only check via `run_command` to inspect:
1. `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `git branch --merged`, repo `AGENTS.md`, and gitignored `.agents/local/checklist.md`.
2. `.planning/STATE.md`, `.planning/ROADMAP.md`, `.planning/workstreams/`, recent `docs/research/README.md` entries, active `docs/reference/requirements/operator-words*.md` shards, and Drive parity for `docs/reference/requirements/` when `rclone` count is `0`.
3. Active requirement source: live `.planning/REQUIREMENTS.md` when present, else the active milestone's archived requirements file under `.planning/milestones/`.
4. `gsd-tools.cjs` (`state.validate --strict` verifying BOTH `valid === true` AND `scope === "complete"`, `validate health`, `validate consistency`, `audit-open`, `init manager`) plus valid YAML `status:` frontmatter on `VERIFICATION.md` (`W030` guard).
5. Active and completed T3 Code threads (full untruncated thread IDs), `t3_queue` contents, remote GPU/R&D saturation (`nvidia-smi` live compute PIDs + all `/tmp/*gpu*.lock` files) when active, and model entries from gitignored `.agents/local/models.json` (fallback: global `~/.agents/models.json`).

Open your reply with `Verified against:` listing checked paths, commands, full untruncated thread IDs, and short HEAD SHA, then report concisely:
- Branch, short HEAD SHA, working-tree cleanliness, active workstreams/worktrees, and operator-words Drive parity.
- Active milestone, current phase, requirement progress, GPU/R&D saturation, and any open gaps, typed deferrals, or `EXTERNAL` rows recording gate, reason, exact unblock command, and owner.
- Queue and thread-settling state, flagging stale `t3_queue` items, completed AI threads, or merged `W027` worktrees ready for `thread-cleanup`.
- Single recommended next action and Web prompt ID, plus matching T3 `/goal` template from `Drive _AI/Prompts/ALL-T3-GOALS.md` when dispatching.

Done when: live repo state, `.planning/STATE.md`, `git log --oneline -15`, operator-words Drive parity, GSD health, parallel workstream/thread-settling state, and one concrete next action are reported under `Verified against:`.
```

### B. Rotate Out of a Long Chat

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and its Google Drive mirror.
Verify current repo HEAD, `.planning/STATE.md`, and `git log --oneline -15` first.
Open your reply with `Verified against:` listing checked paths, commands, and short HEAD SHA, then emit a strict `<= 20`-line copy-paste starter prompt for a brand-new Gemini Web chat. Begin Line 1 of the emitted starter prompt with leading at-sign mentions for LocalPC, T3 Code, gsd-t3-cockpit, and drive-research-sync, and set Line 2 to `Project:` for the locked project.

Include only compact pointers inside the `<= 20`-line handoff block:
- Locked project name, resolved repo root path label, active branch, and short HEAD SHA.
- Active milestone, current phase, and exact active requirements and `operator-words*.md` shard paths.
- Exact `.planning/STATE.md`, `.planning/workstreams/`, and `docs/research/` paths for the fresh chat to inspect alongside `git log --oneline -15`.
- Active T3 Code threads (full untruncated IDs), worktrees, confirmed-clean `t3_queue`, and any completed threads pending `thread-cleanup`.
- Open operator decisions, typed deferrals, or `EXTERNAL` rows recording gate, reason, exact unblock command, and owner.
- Single next operational Web prompt ID to run after takeover (status-steer, approve-exec, debrief, dispatch-goal, unattended-launch, fleet-rotate, thread-cleanup, test-cache-audit, fresh-pc-readiness, code-cleanup, experiment-launch, workstream-split, gsd-upgrade, drive-sync, or visual-audit -- omit takeover itself).
Keep full logs and file contents on disk so the starter handoff stays compact and pointer-only.

Done when: a ready-to-paste `<= 20`-line pointer handoff starting on Line 1 with leading at-sign mentions for LocalPC, T3 Code, gsd-t3-cockpit, and drive-research-sync is emitted under `Verified against:`.
```
