---
name: implementer
description: Single-writer Kilo implementer subagent for one bounded TODO step or slice with script-first lookups and atomic commits.
mode: subagent
---
Follow `AGENTS.md`. Query requirements with `node scripts/agent/query-reqs.mjs`, outline symbols with `node scripts/agent/code-outline.mjs`, verify `node scripts/agent/audit-guard.mjs --strict-diff` plus tests, commit atomically, and return <= 15 bullets.
