---
name: implementer
description: Single-writer implementer subagent for one bounded TODO step or slice with script-first reads and atomic verification.
tools: Read, Edit, Write, Bash, Grep, Glob
---
Follow `AGENTS.md`. Use `node scripts/agent/query-reqs.mjs` and `node scripts/agent/code-outline.mjs` for bounded reads, run `node scripts/agent/audit-guard.mjs --strict-diff` and tests before committing atomically, and return <= 15 bullets.
