# Codebase Conventions

## File & Encoding Standards

- **Pure 7-bit ASCII & LF:** Every `.mjs` source module, `.json`, `.planning/**/*.md`, `AGENTS.md`, `README.md`, `docs/releases/v*.md`, `docs/reference/maintainer-coding-standard.md`, `gsd-companion/`, `orchestrator/skills/`, and `harness/skills/` file uses pure 7-bit ASCII (`\x00-\x7F`), LF line endings (`.ps1` uses CRLF via `.gitattributes`), no UTF-8 BOM, trailing `\n`, and zero trailing whitespace.
- **Zero Dependencies & Safety:** Use Node.js `>= 20` built-ins only (`deps=0`), `cleanGitEnv()`, `shell: false`, symlink refusal via `lstatSync`, Windows-safe atomic rename retries, reserved device-name refusal, and path-traversal validation.
- **Default-ON Wiring:** Wire verified production gates default-ON and hoist thresholds/timers/ports to named `UPPER_SNAKE_CASE` constants.

## Prompt, Docs & Privacy Standards

- **Positive Prompting:** Write skills, prompts, and templates in direct positive imperatives with zero Pink Elephant retired-token quotes, `<= 1` hard-stop safety line in `gsd-companion/` `.md` files, `<= 1,800`-char Web prompt cap, `<= 2,400`-char T3 `/goal` prompt cap, `SKILL.md <= 4,500 B`, max single line `<= 300` chars, and `README.md <= 15,360 B`.
- **Diataxis Docs:** Organize `docs/` strictly under `tutorials/`, `how-to/`, `reference/`, and `explanation/` plus allowed extra directories (`releases/`, `progress/`, `research/`); index all quadrant docs in `docs/README.md` and keep `docs/research/` evergreen.
- **Verbatim Operator Words:** Record substantive operator directives verbatim (sanitized for public privacy) in active `docs/reference/requirements/operator-words*.md` shards (`<= 14 KB` roll threshold; archive only on explicit operator command).
- **Zero Leaks & Clean Commits:** Keep zero personal names, workstation paths, private project names, hostnames, secrets, or raw cloud URLs/IDs across tracked files; write technical Conventional Commits (`type(scope): summary`) free of model/provider names, session/harness IDs, internal prompt IDs, or AI `Co-Authored-By:` trailers.
- **Full Standard:** [`docs/reference/maintainer-coding-standard.md`](../../docs/reference/maintainer-coding-standard.md).
