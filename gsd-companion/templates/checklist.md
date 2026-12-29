# Permanent Operator Nitpicks, Concerns & Standing DO/DONT Checklist

> **Role Split & Cap (`<= 16 KB` / `16,384 B` per Active Shard):** This file stores **permanent operator nitpicks, recurring concerns, and standing DO/DONT rules** across sessions. Keep live sprint, phase, wave, active-thread, and blocker status exclusively inside `.planning/STATE.md`, `.planning/ROADMAP.md`, `.planning/REQUIREMENTS.md`, `.planning/HANDOFF.*.json`, and `/gsd-audit-uat` so permanent operator rules stay intact with zero transient status overwrites.
> **Sharding & Worktree Visibility:** When this active shard approaches `16 KB` (`16,384 B`), roll new entries into `checklist-part-2.md` (archiving entries strictly on explicit operator command). To keep standing rules visible inside isolated git worktrees, either mirror this checklist to git-tracked `docs/reference/standing-checklist.md` OR pass the explicit repo-root path `<repo-root>/.agents/local/checklist.md` inside every worktree `/goal ` prompt when gitignored.

## Project Identity

- **Project:** `[PROJECT_NAME]`
- **Active Profile(s):** `[none | web-ui-e2e | remote-compute-fleet | repo-gates-and-docs]`
- **Worktree Visibility Mode:** `[tracked docs/reference/standing-checklist.md | explicit <repo-root>/.agents/local/checklist.md pointer]`

## 1. Permanent Operator Nitpicks & Recurring Concerns

Record durable operator preferences, recurring friction points, and visual/behavioral nitpicks verbatim with date provenance so future sessions honor them automatically:

- `[YYYY-MM-DD]` -- `[Standing UX, workflow, or quality nitpick verbatim]`
- `[YYYY-MM-DD]` -- `[Recurring concern and expected verifiable behavior]`

## 2. Standing DO / Guardrail Rules

Record durable project-specific operating standards that complement root `AGENTS.md`:

- **DO:** `[Concrete positive rule, required proof, or preferred pattern]`
- **DO:** `[Explicit verification check or domain invariant that must hold on every change]`
- **Guardrail:** `[Explicit boundary requiring verbatim operator sign-off before altering]`

## 3. Explicit Operator Sign-Off Gates

| Area / Behavior | Current Approved Default | Sign-Off Requirement Before Changing |
| --- | --- | --- |
| `[Startup flow / auth gate]` | `[Default behavior]` | `[Explicit verbatim operator approval required]` |
| `[Public API / schema / CLI]` | `[Stable contract]` | `[Explicit operator confirmation + migration plan]` |

## 4. Standing Checklist Discipline

- Keep `.planning/STATE.md`, `.planning/ROADMAP.md`, `.planning/REQUIREMENTS.md`, `.planning/HANDOFF.*.json`, and `/gsd-audit-uat` as the sole live authority for sprint, wave, thread, and blocker state.
- Keep each active standing checklist shard `<= 16 KB` (`16,384 B`), rolling to `checklist-part-2.md` when approaching the limit and archiving strictly on explicit operator command.
- Keep `.agents/local/checklist.md` gitignored (or maintain a sanitized git-tracked `docs/reference/standing-checklist.md` visible to every isolated worktree), and pass the explicit repo-root path in every worktree `/goal ` prompt.
- Never store secrets, API keys, tokens, credentials, personal machine paths, or transient wave/thread dumps in this checklist.
