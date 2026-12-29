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

No project skills found. Add skills to any of: `.agents/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->

## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd-fast` for a trivial task inline, with no subagents and no PLAN.md
- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.

The text between the `GSD:` start and end marker comments in this file is generated and gets replaced, so project text goes outside them.
<!-- GSD:workflow-end -->

<!-- GSD:profile-start -->

## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->

## Maintainer Reference & Standing Rules

- **Authoritative Docs & Drive Sync (This Repo Only):** Consult and update [docs/reference/](docs/reference/) on every change -- especially [docs/reference/cause-effect-and-operator-words-matrix.md](docs/reference/cause-effect-and-operator-words-matrix.md), [docs/reference/operator-words-compliance-ledger.md](docs/reference/operator-words-compliance-ledger.md), [docs/reference/maintainer-coding-standard.md](docs/reference/maintainer-coding-standard.md), active verbatim `operator-words*.md` shards ([operator-words.md](docs/reference/requirements/operator-words.md)), and @.planning/codebase/TESTING.md -- then finish with single-flight additive Google Drive sync (`Projects/agent-overwatch/`).
- **Canonical Planes:** Keep `gsd-companion/` as the sole canonical `@opengsd/gsd-core` companion source inside `agent-overwatch`, tool-agnostic Web assets in `orchestrator/`, and PC harness assets in `harness/`.
- **Strict Thin-Coordinator:** Delegate implementation slices (1 writer at a time, `modelSelection`, `RESEARCH_EVIDENCE` or `RESEARCH_NEEDED:` plus before/after disk perf data on runtime/compute edits), multi-file exploration (> 2 files), and read-only diff checks (`edit: deny`); rotate on `SESSION_COMPACTED` and drain `STALE_QUEUE_CALLBACKS` before `settle`.
- **Provider-Blip Hysteresis:** Verify `orchestrator_capabilities` and spend 1 clean retry before failing `bulk tier` lanes over to `high-reasoning tier`, logging verified state in `_handoff/HANDOFF.md`.
- **Quality & Safety Gates:** Keep Node `>= 20` built-ins only (`deps=0`), pure 7-bit ASCII LF files, positive concise prompts, clean Conventional Commits, and all 5 pre-commit gates green; verifiers run Omission Audit, Wiring & Default-Path Check, and Fresh-Artifact Check.
- **Operator Approval Boundary:** Hold `git push`, `git tag`, `npm publish`, and destructive Drive actions for explicit approval; keep live Drive `_AI/` runtime-only (`Skills/`, `Prompts/`, `Templates/`, `Local-Skills/`, `gdrive-project-schema.md`) and maintainer/dev/archive assets in `Projects/agent-overwatch/`.
