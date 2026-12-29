# Permanent Operator Preferences & Standing Checklist

> **Role Split & Cap (`<= 16 KB` / `16,384 B` per Active Shard):** This file stores **permanent operator preferences, recurring quality concerns, and standing operating rules** across sessions. Keep live sprint, phase, wave, active-thread, and blocker status exclusively inside `.planning/STATE.md`, `.planning/ROADMAP.md`, `.planning/REQUIREMENTS.md`, `.planning/HANDOFF.*.json`, and `/gsd-audit-uat` so durable rules stay intact without status overwrites.
> **Sharding & Worktree Visibility:** Roll new entries into `checklist-part-2.md` as the active shard nears `16 KB` (archiving entries strictly on explicit operator command). To keep standing rules visible inside isolated git worktrees, either mirror this file to tracked `docs/reference/standing-checklist.md` OR pass `<repo-root>/.agents/local/checklist.md` explicitly inside worktree `/goal ` prompts.

## Project Identity

- **Project:** `[PROJECT_NAME]`
- **Active Profile(s):** `[none | web-ui-e2e | remote-compute-fleet | repo-gates-and-docs]`
- **Worktree Visibility Mode:** `[tracked docs/reference/standing-checklist.md | explicit <repo-root>/.agents/local/checklist.md pointer]`

## 1. Permanent Operator Preferences & Recurring Concerns

Record durable operator preferences, friction points, and visual or behavioral standards verbatim with date provenance so future sessions honor them automatically:

- `[YYYY-MM-DD]` -- `[Standing UX, workflow, or quality preference verbatim]`
- `[YYYY-MM-DD]` -- `[Recurring concern and expected verifiable behavior]`

## 2. Standing Operating Standards

Record durable project-specific operating standards that complement root `AGENTS.md`:

- **Standard:** `[Concrete positive rule, required proof, or preferred pattern]`
- **Invariant:** `[Explicit verification check or domain invariant that must hold on every change]`
- **Guardrail:** `[Explicit boundary requiring verbatim operator sign-off before altering]`

## 3. Explicit Operator Sign-Off Gates

| Area / Behavior | Current Approved Default | Sign-Off Requirement Before Changing |
| :--- | :--- | :--- |
| `[Startup flow / auth gate]` | `[Default behavior]` | `[Explicit verbatim operator approval required]` |
| `[Public API / schema / CLI]` | `[Stable contract]` | `[Explicit operator confirmation + migration plan]` |

## 4. Standing Checklist Hygiene

- Keep `.planning/STATE.md`, `.planning/ROADMAP.md`, `.planning/REQUIREMENTS.md`, `.planning/HANDOFF.*.json`, and `/gsd-audit-uat` as the sole live authority for sprint, wave, thread, and blocker state.
- Keep each active standing checklist shard `<= 16 KB` (`16,384 B`), rolling to `checklist-part-2.md` when approaching the limit and archiving strictly on explicit operator command.
- Keep `.agents/local/checklist.md` gitignored (or maintain a sanitized tracked `docs/reference/standing-checklist.md` visible to every isolated worktree), passing the explicit repo-root path in every worktree `/goal ` prompt.
- Never store secrets, API keys, tokens, credentials, personal machine paths, or transient wave/thread dumps in this checklist.
