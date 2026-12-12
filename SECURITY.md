# Security & Terms-of-Service Policy

## Core Security Invariants

1. **Zero runtime npm dependencies:** All CLI tools under `bin/`, `installer/`, `harness/tools/`, and `scripts/` rely strictly on the Node.js `>= 20.0.0` standard library, eliminating third-party supply-chain risk.
2. **Zero credential scraping or unauthorized API proxying:** Agent Overwatch never reads OAuth stores, `auth.json`, OS keyrings, or proprietary CSRF tokens from external processes.
3. **Terms-of-Service-compliant session lifecycle:**
   - **OpenCode Desktop (v2):** Dispatches and rotates exclusively via OpenCode's official CLI (`opencode-cli run`) connected to its local shared service.
   - **Antigravity Desktop:** External supervision is strictly read-only (`?mode=ro` SQLite summaries and transcript tails). Session creation is performed exclusively from inside the active Antigravity session itself via its built-in `conversations` skill.
4. **Path containment & symbolic-link refusal:**
   - `inbox-watchdog.mjs` (`--draft`, `--send`, `--recall`, `--stage`) rejects path traversal (`..`), leading-dot/underscore slugs, and symbolic-link write or packet targets, and ignores `_`- and `.`-prefixed directories (`_staging/`) when scanning `_handoff/inbox/`.
   - `agent-overwatch init` refuses to overwrite symbolic-link destinations and backs up pre-existing config files under `.temp/agent-overwatch-backups/<timestamp>/` when `--force` is supplied.
5. **Dynamic identity & path redaction:** `record-prompt.mjs` redacts local OS usernames, `git config user.name`, and absolute home/repository paths before recording prompts, while `audit-guard.mjs` blocks accidental commits of machine-local paths or personal identities in standing documentation.

## Reporting a Vulnerability

Please report security issues privately via [GitHub Security Advisories](https://github.com/punal100/agent-overwatch/security/advisories/new) rather than opening a public issue. Include reproduction steps, affected version (`agent-overwatch --version`), and operating system / Node.js version.
