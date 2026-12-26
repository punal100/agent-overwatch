# AGENTS.md — [Replace per project: Project Name]

Standing repo rules under global `@opengsd/gsd-core` (`claude_md_assembly.mode: "link"` in `.planning/config.json`). `gsd-tools.cjs query generate-claude-md --auto` refreshes inside `<!-- GSD:* -->` markers; durable project rules live outside them.

<!-- GSD:project-start source:PROJECT.md -->
## Project
@.planning/PROJECT.md
<!-- GSD:project-end -->

<!-- GSD:stack-start source:codebase/STACK.md -->
## Technology Stack
@.planning/codebase/STACK.md
<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->
## Conventions
@.planning/codebase/CONVENTIONS.md
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->
## Architecture
@.planning/codebase/ARCHITECTURE.md
<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->
## Project Skills
Project-scoped skills auto-discover from `.agents/skills/*/SKILL.md` (populated on refresh).
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->
## GSD Workflow Enforcement
Start repo edits through a GSD entry point unless explicitly bypassed: `/gsd-fast` (trivial inline edit), `/gsd-quick` (small ad-hoc fix/doc), `/gsd-debug` (bug investigation), or `/gsd-execute-phase` (planned phase work).
<!-- GSD:workflow-end -->

## Standing Execution & Research Rules (Layer 1)

1. **3-Tier Research First:** Query `Context7` (`resolve-library-id` -> `query-docs`) -> official docs/changelogs -> `websearch`. Treat training weights as a hypothesis, verify negative claims against official docs before asserting them, and resolve researchable technical questions autonomously.
2. **Thin-Coordinator & Subagent Discipline:** Keep `1` writer/executor at a time on a shared git index; absorb heavy reads, diffs, and raw logs inside subagents returning `<= 20`-line summaries; rerun missing or garbled subagent results rather than assuming success; resume cold starts or post-compaction strictly from `.planning/STATE.md` + `git log --oneline -15`.
3. **2-Fail Escalation Breaker:** After 2–3 verifier failures on the same issue, escalate to a fresh Planner for root-cause re-research and re-planning instead of blind retries.
4. **Atomic Git, `EXTERNAL` & Typed Deferrals:** Check `git status --short` per step, stage explicit file paths (`git add`), keep forward-only local commits (hold `git push`, default-branch merges, tags, deletes, and paid spend for approval), and preserve sibling worktrees. Label non-local hardware/remote gates `EXTERNAL` (`gate, reason, exact unblock command, owner`; report `software-complete; release blocked on EXTERNAL rows` while open) and keep operator-signed deferrals typed (`what, why, who, when, closing command`) and separate from satisfied requirements.
5. **Docs & Research Hygiene (`.planning/` `W019` Guard):** Restrict `.planning/` root strictly to canonical GSD files (audits in `.planning/ui-reviews/`, archives in `.planning/milestones/`, transient binaries/PNGs in `.cache/`). Keep optional evergreen `docs/research/` (1:1 Drive mirror) and verbatim `docs/reference/requirements/operator-words.md` read-only during `/gsd-docs-update` (`--verify-only` or canonical docs only). Never log or commit secrets, tokens, `.env`, keys, or local paths.
6. **T3 `/goal` Size & Unstick Discipline:** Keep every dispatched T3 `/goal` message strictly under `4,000` characters. Because passive steers on busy T3 sessions can queue indefinitely in `t3_queue`, interrupt and force-send or launch a fresh file-disjoint T3 session when redirecting a busy/wedged thread instead of stacking queued steers.

## Project-Specific Boundaries & Pointers

- `[Replace per project]` **Domain & QA Checklists:** Keep durable fixture, QA, and domain specs in `.planning/codebase/TESTING.md` and `docs/reference/requirements/`, and place optional evolving personal convenience checklists in gitignored `.agents/local/` rather than hardcoding tracked checklist skills or expanding `AGENTS.md`.
- `[Replace per project]` **Hard Boundaries & Contracts:** Runtime/stack invariants, UI design-system contracts, and read-only paths.
- `[Replace per project]` **Build, Test & GSD Health Commands:** Unit/integration tests, lint/typecheck/build, and `gsd-tools.cjs` (`validate consistency`, `validate health`, `audit-open`, `init manager`).
