# Contributing

Contributions that improve cross-harness portability, context-rot prevention, or deterministic verification gates are welcome.

## Standards

1. **Zero runtime npm dependencies:** All tools in `harness/tools/` and `installer/` must rely solely on the Node.js `>= 20` standard library.
2. **Harness-agnostic tools:** Never hardcode harness-specific paths, model endpoints, personal usernames, or machine-local roots inside `harness/tools/*.mjs`. Put runtime-specific projections under `harness/adapters/<runtime>/`.
3. **UTF-8 & link integrity:** Keep files UTF-8 encoded with LF line endings (`.ps1` uses CRLF via `.gitattributes`). Run `npm test`, `npm run audit:docs`, `npm run release:check`, and `npm run pack:check` before opening a pull request. The privacy gate must report `0` findings across every tracked text file.
4. **Terms-of-Service safety:** Never add token scrapers, credential readers, or unauthorized internal API proxies for any proprietary agent runtime.
