# cleanup-codebase — Read-Only Dead Code, Wrapper & Docs Hygiene Audit

**When to use:** Auditing dead code, duplicate wrappers, unreferenced modules, orphan worktrees/branches, and stale documentation across the repo before approving cleanup edits (edit Line 2).

```text
@LocalPC @supervising-cockpit
Scope: [SUBDIR_OR_FULL_REPO]

Assume the locked project and follow `supervising-cockpit`. Run a READ-ONLY hygiene audit across Line-2 Scope, holding all deletions and edits until approved.

Run 1 compound read-only check inspecting:
1. **Dead Code & Duplicates:** Identify unreferenced runtime modules, obsolete duplicate scripts or wrappers, leftover debug files, and untracked scratch binaries outside `.cache/`.
2. **Git & Worktree Hygiene:** Inspect `git status --short`, `git worktree list`, and `git branch --merged` for retired worktrees or merged local branches ready to prune.
3. **Docs & Links:** Check landing `README.md` indexes, sibling guides, `AGENTS.md` path links, and active + archive Markdown links (`broken = 0`), keeping `docs/research/**` and `operator-words*.md` read-only.

Open with `Verified against:` (checked paths, commands, short `HEAD` SHA). Separate safe cleanup candidates from operator-approval items and propose the exact GSD tier (`/gsd-fast`, `/gsd-quick --validate`, or `/gsd-phase`).

Done when: verified cleanup inventory and recommended GSD routing appear under `Verified against:` with zero mutations executed.
```
