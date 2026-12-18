# Operator words — verbatim (active)

Rank-1 authority for this repository (`< 15 KB` active cap; older entries auto-archive via `node scripts/agent/record-prompt.mjs --kind operator`).

## Archive shards

| Shard | Scope | Authority |
| --- | --- | --- |
| [`goal-prompts.md`](operator-words-archive/goal-prompts.md) | Numbered `/goal` prompts (`GP-NN`) | Goal provenance |

---

## Active Directives

### P01 (2026-12-14 07:00 UTC) — v1.3.3 audit directive

```text
Issues i noticed 1. Web Schedule wake up is hyper focused(the prompt inside schedule wake is also outdated) instead of being generic, hence details are lost, None of the Web Skill(there is only 3 Skills it is not that much anyway) not being fully followed 2. session self churning and rotation did not even happen, our custom cron job either is not being used or being ignored 3. parallel sessions multiple work trees and mainly the skeptical, verification, audit etc session Stacks in T3 as well as web are not being Done, batantely ignored this is massive downgrade from the previous 1.2.0 version, the only issue with that version was Flakely juggeling, but it still proved to be much better you follow the Skills now Do multi Stage plan for the next v1.3.3, handoff to the same T3 Session ask it to churn in multi stuff Atlest you follow the Skills
```

### P02 (2026-12-14 09:58 UTC) — v1.3.3 anti-parroting & web custom instructions directive

```text
Add anti-parroting with a MANDATORY PRE-RESPONSE GATE (ZERO-PARROT) and a 1-line `Verified against:` header, plus widened casual-prompt triggers (project/dataset/asset/requirement/status) across all 3 bundled Web skills (`pc-dev-workspace`, `project-drive-sync`, `t3-code-agent`). Add a drop-in vendor-neutral Web AI custom instructions template (`orchestrator/workflows/web-custom-instructions.md` + `overwatch.mjs prompt --kind web-instructions`) with 3 concise numbered rules only: 1. Zero-Parrot/Verify-First with a 1-line `Verified against:` header; 2. Always Load Project Skills on casual project/dataset/requirement/status prompts; 3. Superseded Terms & Hard Violations — newest `operator-words.md` wins, flag violations like `freshSession: true` on Main Orchestrator directly as `VIOLATION`. Omit platform-specific mode names ("Chat/Tasks") to avoid host policy filters.
```

### P03 (2026-12-14) — v1.3.4 web session handoff directive

```text
Add a vendor-neutral manual Web session handoff skill (`orchestrator/skills/web-session-handoff/SKILL.md`), workflow copy-paste template (`orchestrator/workflows/web-session-handoff.md`), and CLI prompt kind (`overwatch.mjs prompt --kind web-handoff`, with `< 500`-char `--pointer` + `--brief-out` support) for `agent-overwatch` v1.3.4. Enforce strict mode-neutral, wakeup/schedule/cron-free, zero-hardcoded-status rules: Two-Artifact Split (flush unsaved decisions, rejected dead ends, and verified research into durable repo/Drive artifacts first, never seeding AI prose into `operator-words.md`; then emit a `<= 20`-line pointer-only handoff prompt containing generic `<project-id>` and repo/Drive `INDEX` pointers, `<= 5` standing constraints or rejected dead ends with WHY, explicit `KNOWN GAP:` line(s), and passing the Stranger Test). On receiving the handoff, the incoming session must verify live state directly (`t3_thread_list(includeSubagents=true)`, Drive `INDEX`, `docs/reference/requirements/operator-words.md`, `TODO.md` + active roadmaps), open with `Verified against: ...`, and STOP so the user decides the next prompt. Include the compact Line-1 `MANDATORY PRE-RESPONSE GATE (ZERO-PARROT)` in the skill, byte-for-byte parity between the workflow template and `generatePrompt("web-handoff")`, version bump to `1.3.4`, release notes (`docs/releases/v1.3.4.md`), docs, and full test/release verification.
```

### P04 (2026-12-14) — v1.3.4 T3 Code shared MCP configuration directive

```text
ok so far context7 was not used?
i have configured context7 in both antigravity and opencode with the API
this is a major issue,
the agent-overwatch should state in readme that T3 Should have mcp configured as well because opencode and atnigravity mcp cant be used form t3 relaibely
```

### P05 (2026-12-14) — v1.3.4 free-only MCP surface and lightweight T3 template/skill upgrades directive

```text
44 tools for `tinyfish` seems a bit too much, just need free stuff only
option 2 then 1
```

### P06 (2026-12-14) — v1.3.4 / v1.3.5 20m Dedicated T3 Cron interval directive

```text
`T3 Cron Supervisors` starts every 1 hour? it is supposed to check every 20 minutes, 1 hour is for web
yes do so 1.3.4 and 1.3.5
```

### P07 (2026-12-14) — v1.3.5 Split-by-Audit-Type verifier routing directive (Option B)

```text
option b sounds good
```

### P08 (2026-12-14) — v1.3.6 GitHub Actions CI failure report

```text
github tests fails
```

### P09 (2026-12-14) — v1.3.6 Google Drive sync edge-case hardening directive

```text
@project-drive-sync Lets discuss Edge cases that have not yet been covered or ignored
all
```

### P10 (2026-12-14) — v1.3.6 sanitized multi-project Web Skills sync directive

```text
some updates were done to the Web Skills not sue if it s necessary check it, if good we can sync it to our agent-overwatch

yes,
Strip the Project specific things, because i got 2 Projects right now later i will have more
```

### P11 (2026-12-14 17:28 UTC) — Add 6 lean Web AI supervisor prompts (interactive, handoff, scheduled, unattended) to repo & README

```text
we now have 5 Prompts add it to example, template or what where ever necessary and update README these are pretty good
commit them
and one more prompt for unattended, when i cant `real human decision` so the gemini web has to take decision and hand off to peer review it to the t3 sessions
```

### P12 (2026-12-14 18:21 UTC) — Pre-live edge-case hardening, profiling, and first-time-user UX directive

```text
From live state first (no guessing), let's research via web search (official docs, research papers, forums, issue trackers, real-world opinions/discussions), discuss, cross-check, and verify uncovered edge cases and failure-point prevention for agent harness — report your cited findings here first, then inform/steer the active T3 Code main session (don't spawn a colliding duplicate).

Every edge case and failure point has to be handled before Live Testing: record this directive verbatim in `operator-words.md` first, run a full supervision check plus adversarial audit (bug hunt, empirical repro, property-based/regression tests, prove/break implicit invariants, hardcodes, no synthetic/mocked proxies), profile/optimize bottlenecks & hardware utilization, and prove first-time-user UI/UX discoverability against real user feedback/forums.

Spin up parallel sessions and swarms under the main session (isolated worktrees, explicit models, independent read-only verifier) for all this work.

Sync/reconcile `TODO.md`, `HANDOFF.md`, and docs locally and on Drive, zero drift from operator words, verify assumptions, features, prior audit findings, and catch any silently ignored/deferred requests.
```

### P13 (2026-12-15 02:49 UTC) — v1.3.6 — patch 5 R2 non-blocking P2 items before merging PR #1

```text
patch first
```

### P14 (2026-12-15 06:45 UTC) — v1.3.7 supervision hardening audit directive

```text
Audit both my projects on old agent-harness, they are real world usage. one maing thing i noticed is that schedule task instruction is smply glossed over when compared to non secheudle task, because sechedule tasks useses lower bulk-tier model, when i manually send the prompt with high-reasoning model its good. T = task(formerly worker-tier), C = Chat. and i am not even sure of teh parallel sessions did work as per AGENTS.md or not, not sure if it did all the multi stage audit, checking web search etc. first do 1.3.7 then we can update both repos
```

### P15 (2026-12-15 08:14 UTC) — v1.3.7 Option A 8 lean Web AI supervisor prompts directive

```text
shouldnt new template prompts be created for web? similar to the prompts i created `20698f42571d6ffdd5e3ba0ff803534f623e16a2`? Option A is clean
```

### P16 (2026-12-15 14:42 UTC) — v1.3.8 P16 prompt engineering, generic Skills, agent-harness gates, supervisor-workflows skill, anti-bloat docs directive

```text
Many issues regarding the prompt engineering for agent-harness, so update v1.3.8
1. when i wrote the operator prompts, i mentioned web skills for reference, why is it called web skills here? it is just skills
2. for some unknown reason magic number`v1.3.7` gates is hardcoded into prompts, and i assume same hardcode is done for the internal toos, it should be called `agent-harness` gates
3. There are 8 web prompts, ideally there should be skill equivalent as well, so a user does not need to copy paste and rot the web context with same repeated copy of prompts, instead they can just reference the skill
4. the docs that get updated are bloated on every turn instead of having smaller dedicated docs and subfolders in gdrive
```

### P17 (2026-12-15 14:43 UTC) — v1.3.8 P17 skills progressive-disclosure refactor directive

```text
would you agree that the current web skills we have are word salads and break every possible prompt engineering good pratices?
yes make it part of v1.3.8
```

### P18 (2026-12-15 15:32 UTC) — v1.3.9 P18 unified T3-first MCP and canonical skill-root recommended setup directive

```text
You do this right now(so much conflicting skills, redundant skills and mcps) and also inform this for the session v1.3.9(recommended setup similar to how we recommended T3Code)
context7 and tinyfish should live in t3code only with skills living in t3 code only, disable all the Skills and MCP in opencode and antigravity that i Added, there are redudant tinyfish skills only carry over the skills that are enabled in our tinyfish wrapper,
this will be recommened workflow for t3 as well

1. Unified multi-provider workflow under T3 Code: Run both Antigravity and OpenCode connected through T3 Code with a single, consistent setup.
2. One single per-project skill location: Keep project-level skills in a single canonical directory per repository—no duplicate copies across provider-specific folders—usable by both Antigravity and OpenCode.
3. One single global skill location: Keep personal cross-project skills in a single canonical global directory shared across both Antigravity and OpenCode, without duplicating files.
4. Full control to remove or hide unwanted OpenCode skills: Eliminate lingering OpenCode skills (built-in, auto-scanned, plugin-injected, or cached) that remain visible even after disabling MCP servers.
5. Configure MCPs and skill settings once in T3 Code: Manage MCP servers and skill toggles centrally in T3 Code and have OpenCode use them directly without maintaining duplicate configs in OpenCode.
6. Reliable MCP and skill inheritance in T3-spawned subagents: Ensure OpenCode subagents spawned by T3 Code (even though they show up in OpenCode Desktop) still have full access to your T3-configured MCPs and shared skills.
```

### P19 (2026-12-15 15:32 UTC) — v1.3.9 P19 T3-side role skills and slim AGENTS.md directive

```text
we can fix both managed projects once we ship the v1.3.9
now would you agree that we are missing crucial skills for the t3 Code, without it current web or some other harness repeates the same things duplicating it, which in it self causes context rot? you can confirm by auditing older sessions of the 2 projects
yes do it, Update operator-words then inform the session for v1.3.9 give full context
before that check webearch, forums and promt engineering community for best pratices
```

### P20 (2026-12-15 15:32 UTC) — v1.3.8 P20 zero positional numbers in supervisor-workflows directive

```text
what is this run 2,3,5 magic numbers? Absolute worst form of prompt engineering, this is anti pattern as well
```

### P21 (2026-12-15 16:45 UTC) — v1.3.9 P21 boilerplate contradiction and living-doc bloat elimination directive

```text
now check for more token heavy redudant contradicting boilerplates
yes you got my word,
before that check webearch, forums and promt engineering community for best pratices
```

### P22 (2026-12-15 16:45 UTC) — v1.3.9 P22 deterministic local model-tier resolver directive

```text
what can be done to avoid this
Root cause: Because personal model slugs are kept out of tracked git files (HANDOFF.md/AGENTS.md) for privacy, a rotated orchestrator queried orchestrator_capabilities after rotation and picked the wrong provider/model instead of the intended local bulk model.
disabling provides is not the solution, our agent-harness has to be robust enough with tools and stuff or something
SKILLs and MCP are different, those are recommendations that we applied, even disabling providers is a recommendations, but a bad one
yes
```

### P23 (2026-12-16 07:33 UTC) — v1.3.9 P23 strict raw .md Google Drive standard, mandatory docs folder, and read-only Drive workspace hygiene audit

```text
check the gdrive of the 2 Projects are they up to standards?
is the good pratcice of multiple sub directly and focused documents used? or is still one single big document being used
and i assume a Dedicated docs folder is there per project
and all the formats are in agent friendly .md format instead of .doc or .docx
yes good for v1.3.9 release
```

### P24 (2026-12-16 12:43 UTC) — v1.3.10 P24 prompt engineering hygiene, T3 session efficiency, and quota conservation directive

```text
shipt 1.3.9
audit this `https://drive.google.com/drive/folders/<REDACTED_DRIVE_FOLDER_ID>` and  all the t3code sessions if any improvements can be made
any advices to the user who does the prompting as well

ad most importantly prompt engineering best practices are being followed or broken

this will be v1.3.10
```

### P25 (2026-12-16 14:15 UTC) — v1.3.10 P25 close workflow/skill omissions, deduplicate boilerplate, and add lean @skill operator prompts

```text
`<repo>/orchestrator/workflows/web-supervisor-prompts.md` seesm outdated?
i dont see it mentioning the new skill?

just to be sure check my previous operator prompts, it seems like you missed many things

yes,
and also instrucit on how to make propts for user,
most importantly prompt engineering best practices are being followed or broken

the user should just be calling the skill with minimal words,
since you audited the sessions i given you earlier in gdrive based on that make Many Prompt example with the `at` skills and they have to be mean

good you pasted the prompts here, put the examples inside agent-overwatch and git commit for 1.3.10 release
```

### P26 (2026-12-16 15:47 UTC) — v1.3.10 P26 embed lean @skill prompt examples in agent-overwatch for release

```text
good you pasted the prompts here, put the examples inside agent-overwatch and git commit for 1.3.10 release
```

### P27 (2026-12-18 12:02 UTC) - v1.3.11 P27 lean fast-ship audit directive

```text
check status,
your entire agent-overwatch is a boilerplate ceremonial bottleneck
https://drive.google.com/drive/folders/<REDACTED_DRIVE_FOLDER_ID>
Aduit it
Complete 1.3.11 and move on to lean 1.4.0 next
only imporatnt stuff needs to be there, no ceremonial stuff
```
