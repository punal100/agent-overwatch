# AGENTS.md — Agent Overwatch

Standing instructions for coding agents working on `agent-overwatch`.

## Core Rules

1. **Two clean domain planes:** Keep Web-based AI supervisor assets under [`orchestrator/`](orchestrator/README.md) (`skills/`, `workflows/`) and PC-installed coding harness assets under [`harness/`](harness/README.md) (`tools/`, `agents/`, `adapters/`, `templates/`). Never introduce numbered directory prefixes or runtime-coupled hacks inside `harness/tools/`.
2. **Zero runtime dependencies & cross-platform parity:** Every `.mjs` module must run on Windows, Linux, and macOS using Node.js `>= 20` built-ins only.
3. **Thin-Coordinator execution:** Delegate multi-file exploration (`> 2` files), implementation slices (`1` writer at a time), and adversarial diff checks (`edit: deny`) to subagents rather than bloating the primary session window.
4. **Verification before commit:** Run `npm test`, `npm run audit:docs`, and `npm run pack:check`. Every check must report `0` failures, `0` broken links, `0` personal/path leaks, and `0` encoding corruptions.
