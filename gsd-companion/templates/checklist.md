# Local Project Checklist (`.agents/local/checklist.md`)

> **Starter Template:** Copy this file into gitignored `.agents/local/checklist.md`. Keep the live file strictly **`<= 6 KB`** and refresh it whenever `HEAD` moves more than `10` commits or active workstreams, gates, or priorities change. Prune closed rows to git/planning history instead of accumulating stale backlog.

## Current Snapshot

- **Project:** `[PROJECT_NAME]`
- **Branch / HEAD:** `[BRANCH]` @ `[SHORT_SHA]`
- **Updated (UTC):** `[YYYY-MM-DDTHH:MM:SSZ]`
- **Active Milestone:** `[MILESTONE]`
- **Active Profile(s):** `[none | web-ui-e2e | remote-compute-fleet | repo-gates-and-docs]`

## Active Workstreams & Threads

| Workstream (`--ws`) | Phase Band | Branch / Worktree | Active Thread ID | Status |
| --- | --- | --- | --- | --- |
| `[stream-name]` | `[NN-MM]` | `[branch-or-worktree]` | `[full-thread-id]` | `[planning / executing / verifying / ready-to-merge]` |

## Priority Open Requirements & Gates

- [ ] `[REQ-ID]` -- `[Concise verifiable requirement or blocking gate]` (`Tier 1/2/3`, owner: `[stream]`)
- [ ] `[REQ-ID]` -- `[Concise verifiable requirement or blocking gate]` (`Tier 1/2/3`, owner: `[stream]`)

## Open `EXTERNAL` Gates (Non-Local Only)

| Gate | Reason Unrunnable Locally | Exact Unblock Command | Owner |
| --- | --- | --- | --- |
| `[gate-name]` | `[missing hardware / external service / credentials]` | `[exact command]` | `[owner]` |

## Active Blockers & Open Action Items

| Action Item / Blocker | Source Turn / Date | Next Concrete Step | Verified Against |
| --- | --- | --- | --- |
| `[item]` | `[YYYY-MM-DD]` | `[next step]` | `[file / command / HEAD]` |

## Standing Discipline

- Keep `.agents/local/checklist.md` gitignored and `<= 6 KB` (archive closed history into `.planning/` or git commits).
- Pass explicit root-repo path pointers when isolated worktrees read `.agents/local/{checklist.md,models.json}`.
- Never store secrets, API keys, tokens, credentials, or personal machine paths in this file.
