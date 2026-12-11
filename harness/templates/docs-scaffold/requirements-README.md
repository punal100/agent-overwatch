# Checkable Requirements Index (Rank 2)

| ID | Requirement | Verification |
| --- | --- | --- |
| `DOC-01` | Keep `operator-words.md` `< 15 KB`, Markdown links valid, UTF-8 clean, and standing docs free of machine-local path or identity leaks. | `node scripts/agent/audit-guard.mjs` |
