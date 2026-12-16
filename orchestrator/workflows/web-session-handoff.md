# Web Session Handoff (Vendor-Neutral)

Manual handoff template for any Web AI orchestrator. Paste the block below into the closing session - or generate it cleanly with `node scripts/agent/overwatch.mjs prompt --kind web-handoff` - to flush durable state first and produce a `<= 20`-line pointer-only handoff prompt for a successor session.

The prompt is mode-neutral, carries no local paths or real identifiers, and keeps the emitted handoff pointer-only so the incoming session orients from live tools instead of stale prose. Open a brand-new chat for every handoff: use a fresh chat instead of pasting a cold-start handoff into an existing long chat. After handoff, resolve model tiers with `node scripts/agent/overwatch.mjs models` and verify the raw `.md` Drive `INDEX.md` plus the mandatory `docs/` folder before acting.

```text
# Web Session Handoff (generic project)

You are closing a Web orchestrator session for <project-id>. Produce a handoff a
stranger can execute, not a narrative. Open the continuation in a brand-new chat:
use a fresh chat instead of pasting into an existing long chat.

## Step 1 - Flush durable state first
Before drafting, write every unsaved decision, rejected dead end, and
verified research finding into durable artifacts: docs/, research/, and the raw
.md Drive INDEX.md (mandatory docs/ folder). Never seed AI prose into
docs/reference/requirements/operator-words.md; that file is human-only Rank-1
verbatim authority.

## Step 2 - Emit a pointer-only handoff prompt (<= 20 lines)
- Pointers only: <project-id>, repository paths, the raw .md INDEX.md path, docs/
  locations, and active docs. No pasted logs, no code dumps, no cached status.
- <= 5 standing constraints or rejected dead ends, each with an explicit WHY.
- One KNOWN GAP: line per unverified, blocked, or open item.
- Stranger Test: a fresh session with zero prior memory must orient from these
  pointers and live tools alone, without trusting stale claims.

## Step 3 - Incoming session protocol
Open a brand-new chat; verify live state directly:
t3_thread_list(includeSubagents=true), the raw .md Drive INDEX.md, docs/,
docs/reference/requirements/operator-words.md, TODO.md, and active roadmaps.
Resolve any model tier via `node scripts/agent/overwatch.mjs models` before
launching work. Open the first reply with a 1-line `Verified against: ...` header,
then STOP so the operator decides the next prompt: never auto-dispatch, never
auto-launch a worker, never act unasked, and act only on the operator's next
prompt.

Generate this prompt with: node scripts/agent/overwatch.mjs prompt --kind web-handoff
```
