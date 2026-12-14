# Web Session Handoff (Vendor-Neutral)

Manual handoff template for any Web AI orchestrator. Paste the block below into the closing session - or generate it cleanly with `node scripts/agent/overwatch.mjs prompt --kind web-handoff` - to flush durable state first and produce a `<= 20`-line pointer-only handoff prompt for the successor session.

The prompt is mode-neutral, carries no local paths or real identifiers, and keeps the emitted handoff pointer-only so the incoming session orients from live tools instead of stale prose.

```text
# Web Session Handoff (generic project)

You are closing a Web orchestrator session for <project-id>. Produce a handoff a
stranger can execute, not a narrative of what happened.

## Step 1 - Flush durable state first
Before drafting anything, write every unsaved decision, rejected dead end, and
verified research finding into durable artifacts: docs/, research/, and the Drive
INDEX. Never seed AI prose into
docs/reference/requirements/operator-words.md; that file is human-only Rank-1
authority holding verbatim operator words.

## Step 2 - Emit a pointer-only handoff prompt (<= 20 lines)
- Pointers only: <project-id>, repository paths, the Drive INDEX path, and active
  doc locations. No pasted logs, no code dumps, no cached status prose.
- <= 5 standing constraints or rejected dead ends, each with an explicit WHY.
- One KNOWN GAP: line per unverified, blocked, or open item.
- Stranger Test: a fresh session with zero prior memory must orient from these
  pointers plus live tools alone, without trusting any stale claim.

## Step 3 - Incoming session protocol
Verify live state directly: t3_thread_list(includeSubagents=true), the Drive INDEX,
docs/reference/requirements/operator-words.md, and TODO.md plus active roadmaps.
Open the first reply with a 1-line `Verified against: ...` header, then STOP so the
operator decides the next prompt. Never auto-dispatch, never auto-launch a worker,
and never act unasked.

Generate this prompt with: node scripts/agent/overwatch.mjs prompt --kind web-handoff
```
