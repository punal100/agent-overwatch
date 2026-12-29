# Contributing

> **Mandatory Maintainer Standard:** Before making any code, prompt, doc, or version-bump change to `agent-overwatch`, read and follow the [Maintainer Coding Standard & Version-Update Checklist](docs/reference/maintainer-coding-standard.md). For downstream user-project operating rules under `@opengsd/gsd-core`, see [`gsd-companion/docs/authoring-guide.md`](gsd-companion/docs/authoring-guide.md).

Contributions that improve cross-harness portability, context-rot prevention, positive prompt hygiene, or deterministic verification gates are welcome.

## Standards

1. **Zero runtime npm dependencies:** All tools in `harness/tools/`, `installer/`, and `gsd-companion/scripts/` rely solely on the Node.js `>= 20` standard library (`deps=0`).
2. **Clean domain planes & harness-agnostic tools:** Keep runtime-specific projections under `harness/adapters/<runtime>/`, keep `orchestrator/skills/` tool-agnostic, and keep `gsd-companion/` inside `agent-overwatch` as the sole canonical companion source of truth (zero personal usernames, hardcoded model endpoints, or machine-local roots).
3. **Pure ASCII, UTF-8/LF, positive prompting & full verification:** Keep non-test `.mjs` files, `README.md`, release notes, and maintainer standards pure 7-bit ASCII with LF line endings (`.ps1` uses CRLF via `.gitattributes`). Run `node gsd-companion/scripts/build-and-check.mjs`, `npm test`, `npm run audit:docs`, `npm run release:check`, and `npm run pack:check` before opening a pull request. Every gate and the privacy scan must report `0` findings across every tracked text file.
4. **Terms-of-Service safety:** Rely strictly on documented official CLIs and sanctioned MCP surfaces; hold token scrapers, credential readers, or unauthorized internal API proxies completely out of the repository.
