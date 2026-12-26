# AGENTS.md - Agent Overwatch

Standing instructions for coding agents working on `agent-overwatch`.

## Core Rules

1. **Clean domain planes & GSD companion kit:** Keep the lean `@opengsd/gsd-core` companion kit under [`gsd-companion/`](gsd-companion/README.md) (`templates/`, `web-skills/`, `prompts/`, `docs/`, `scripts/`), Web-based AI supervisor assets under [`orchestrator/`](orchestrator/README.md) (`skills/`, `workflows/`), and PC-installed coding harness assets under [`harness/`](harness/README.md) (`tools/`, `agents/`, `adapters/`, `templates/`). Never introduce numbered directory prefixes or runtime-coupled hacks inside `harness/tools/`.
2. **Zero runtime dependencies & cross-platform parity:** Every `.mjs` module must run on Windows, Linux, and macOS using Node.js `>= 20` built-ins only.
3. **Strict Thin-Coordinator execution:** Delegate every implementation and cleanup slice (`1` writer at a time, explicit `modelSelection`, `RESEARCH_EVIDENCE` or `RESEARCH_NEEDED:` plus before/after performance measurements on runtime or compute changes), multi-file exploration (`> 2` files), and adversarial diff checks (`edit: deny`) to subagents rather than bloating the primary session window or coding solo (strict Thin-Coordinator enforcement in every phase). Rotate immediately on `SESSION_COMPACTED`; drain stale `t3_queue` callbacks (`STALE_QUEUE_CALLBACKS`) before `settle`.
4. **Verification before commit:** Run `npm test`, `npm run audit:docs`, and `npm run pack:check` (plus `node scripts/verify-release.mjs --allow-untagged` for a release). Every check must report `0` failures, `0` broken links, `0` personal/path leaks, and `0` encoding corruptions. Independent verifiers apply the Omission Audit, Wiring & Default-Path Check, and Fresh-Artifact Check gates.
5. **Provider-Blip Hysteresis:** Verify `orchestrator_capabilities` and spend 1 clean retry before failing `bulk tier` lanes over to the `high-reasoning tier`; never write unverified transient outage claims into `_handoff/HANDOFF.md`.
