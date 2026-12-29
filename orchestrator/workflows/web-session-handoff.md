# Web Session Handoff (Vendor-Neutral)

Manual handoff template for any Web AI orchestrator. Paste the block below into the closing session - or generate it cleanly with `node scripts/agent/overwatch.mjs prompt --kind web-handoff` - to flush durable state first and produce a `<= 20`-line pointer-only handoff prompt for a successor session.

The prompt is mode-neutral, carries no local paths or real identifiers, and keeps the emitted handoff pointer-only so the incoming session orients from live tools instead of stale prose. Open a brand-new chat for every handoff: use a fresh chat instead of pasting a cold-start handoff into an existing long chat. Because Web MCP connectors activate starting on Turn 2 of a fresh chat, use Turn 1 to bind project scope and handoff pointers, then run live MCP verification starting on Turn 2. After handoff, resolve model tiers with `node scripts/agent/overwatch.mjs models` and verify the raw `.md` Drive `INDEX.md` plus the mandatory `docs/` folder before acting.

```text
# Web Session Handoff (generic project)
Close Web session <project-id>: executable handoff, not narrative; continue in brand-new chat (fresh chat).
## Step 1 - Flush durable state
Save decisions, dead ends, verified research to docs/, research/, raw
.md Drive INDEX.md (docs/ folder) when project uses Drive/rclone. operator-words.md is human-only Rank-1 verbatim; never seed AI prose. Fast-ship inner loop: git diff --check, privacy scan, targeted tests, verbatim operator-words; heavy audits only milestone/release; clean .cache/briefs/.
## Step 2 - Pointer-only handoff (<= 20 lines)
- Pointers only: <project-id>, raw .md INDEX.md, docs/, active docs; no logs/code/status.
- <= 5 constraints/dead ends with WHY; one KNOWN GAP: per item.
- Stranger Test: fresh session orients from pointers + live tools.
## Step 3 - Incoming protocol
Open brand-new chat (bind scope on Turn 1; run live MCP checks starting on Turn 2): verify t3_thread_list(includeSubagents=true), INDEX.md, docs/, docs/reference/requirements/operator-words.md, TODO.md, active roadmaps; resolve tiers via `node scripts/agent/overwatch.mjs models`. Open with `Verified against: ...`; then STOP: never auto-dispatch, never auto-launch, never act unasked; act only on next prompt.
Generate: overwatch.mjs prompt --kind web-handoff
```
