# Operator words -- verbatim (active part 2)

Rank-1 authority continuation shard for [`operator-words.md`](operator-words.md) (`P31`-`P48`). Active shards roll to a new active part (`operator-words-part-3.md`, ...) around `14 KB`; entries move into `operator-words-archive/` strictly on explicit operator command (zero automatic archiving). Whenever active operator words change, commit atomically and mirror single-flight to Google Drive `docs/reference/requirements/` in the same turn.

Redaction note: personal names, private project names (`<PROJECT_A>`, `<PROJECT_B>`), local paths (`<REPO_DOCS>`, `<OPERATOR_PROMPT_ARCHIVE>`, `<LOCAL_GSD_CORE>`, `<TEMP_GSD_CORE>`, `<STAGING_PROMPTS>`, `<CHAT_LOGS>`), Google Drive URLs (`<DRIVE_URL>`, `<DRIVE_RESEARCH_URL>`, `<DRIVE_POSTMORTEM_FOLDER>`, `<DRIVE_OPERATOR_WORDS_FOLDER>`), and search-wrapper vendor names (`<WEBSEARCH_WRAPPER>`) are redacted for public privacy while preserving operator wording verbatim.

## Active shards

| Shard | Entries | Status |
| --- | --- | --- |
| [`operator-words.md`](operator-words.md) | `P03`-`P30` | Active |
| `operator-words-part-2.md` (this file) | `P31`-`P48` | Active (current append target) |
| [`operator-words-recovered-part-1.md`](operator-words-recovered-part-1.md) | `O-P31`-`O-P35` (`9` entries) | Active (recovered `feat/v1.5.0`) |
| [`operator-words-recovered-part-2.md`](operator-words-recovered-part-2.md) | `O-P36`-`O-P43` (`12` entries) | Active (recovered `feat/v1.5.0`) |
| [`operator-words-recovered-part-3.md`](operator-words-recovered-part-3.md) | `O-P44`-`O-P53` (`14` entries) | Active (recovered `feat/v1.5.0`) |

---

## Active Directives (Part 2)

### P31 (2026-12-27) -- Audit against operator prompts, research, prompt archive & gsd-core; positive prompting, no pink elephant, descriptive IDs, evergreen docs/research/

```text
1. yes to the prototype folder only
2. these short magic number ids are bad, instead they should be some simple short prompt name as ID, of course full prompt next will be in the same line
3. never mention `<WEBSEARCH_WRAPPER>`, just say websearch, no pink elephant
`<REPO_DOCS>` i think this is missing, backfill research from `<DRIVE_RESEARCH_URL>` including `<OPERATOR_PROMPT_ARCHIVE>` and `<LOCAL_GSD_CORE>` you have my full go ahead
there is one major gap i just noticed, None of our projects have the Research we did, these Research Should Never be archived as well; there is no dedicated everlasting research subfolder in progress, in google drive many major research were done and it is there but there should be some local 1:1 copy or something as well; in fact the folder name `progress` is extremely bad, that too inside docs folder, in fact it should be outside docs named aptly `.PLAN` similar to GSD-core; there has to be some summary as well; but before we do all this, Can you honestly tell me, would it be just better to use `GSD-Core` itself for t3 code?
```

### P32 (2026-12-27) -- Global @opengsd/gsd-core with native per-harness MCPs, lean two-surface prompts & gitignored .agents/local/

```text
looks good, but duplicate mcp wont collide yes? because antigravity and opencode are different, this unified mcp itself looks like boilerplate to me, it is much better if context7 and websearch(`<WEBSEARCH_WRAPPER>` for opencode) is for both harness
lets start then: 1. that research folder can be inside docs folder; 2. nuke agent-overwatch that boilerplate is not needed; 3. we freeze and drop it, basically abandonware, yes backfill them, commit and push
one thing i can think of is agent-harness for the web skills and flows, but this time revolved around gsd-core still this prompts will be useful `<OPERATOR_PROMPT_ARCHIVE>` creating goals and still some prompts modified lean from `<STAGING_PROMPTS>` for interacting with gsd-core; Majority of the things are not required, just very few lean stuff, mainly drive syncs, operating from web, researching on web
also small note: context7 is not on web session; goal has to be less than 4000 characters or goal will not work; and t3 sessions steering might not take effect immediately or they might get queued indefinitely, so force sending and/or creating another session is recommended, i think this can be part of AGENTS.md as well as web skill; checklist is not permanent it changes based on my preferences, better yet checklist can be in a .gitignored folder as well inside .agents or something; AGENTS.md should stay generic to the project pointing to a checklist file
```

### P33 (2026-12-27) -- What to Do and What Not to Do guide for agent-overwatch

```text
first make a README.md or something for What to Do and What not to do for this agent-overwatch, basically good prompt engineering, positive prompting, pink elephant, gsd-core oriented, and the words i said to you regarding this multiple times, even at the start
```

### P34 (2026-12-27) -- Sanitized prompt archive & gsd-core reference guidelines

```text
<OPERATOR_PROMPT_ARCHIVE> put a sanitized copy of it, remove private info have it as a guide line and gsd-core also this, for the moment i got you <TEMP_GSD_CORE> here
```

### P35 (2026-12-27) -- 7-point directive: same-turn operator-words Drive sync, default parallel /gsd-workstreams, thread settling & cleanup prompt, active sharding, lean AGENTS.md, 10-20 parallel sessions & autonomous experimentation loop

```text
Few things,
1. my operator words i said in web is not automatically synced to local and drive
2. Monolith Phases is bad, there should be by default automatically /gsd-workstreams used such that work can be done parallely in non colliding manner, current bottleneck is one phase-plan per execution/planning/research all combined into one task per session, so no multi sessions are happening
3. when ever a thread is completed/done/rotated it has to be settled, also some prompt to audit and archive/delete settled threads is missing in current PROMPTS check `<STAGING_PROMPTS>`
4. operator words should not be one monolith file, they should be divided into multiple files when ever they overflow, archiving of them should only happen when user says(because archiving causes negative impact as we seen)
5. majority of the thing i said earlier can be covered in the AGENTS.md as a lean few lines, checklist is for focused ones, but what i said now are general ones
6. The full power of GSD-core has to be utilized with massive parallelism similar to i was running 10-20 sessions and several stuff parallely per project, there were conflicts yes, but gsd will handle it cleanly here
7. there should be some prompt for auto creating plans, research, execution, verification in a self autonomous experimentation, similar to how i was doing yesterday in both projects pre-gsd, but post-gsd it hit a wall because there are no provision for it
Changes has to be done in Prompts, web prompts, web skills, agents.md/templates, etc
audit the Last 10-15 messages in the two chat i sent `<CHAT_LOGS>`, you will understand few more bottlenecks
record my operator prompts locally and sync to gdrive
```

### P36 (2026-12-27) -- v1.5.1 release version & flat planned phases to separated workstreams conversion utility

```text
this release version lets have it as version 1.5.1; also need some extra utility prompt for converting current already planned phases to separated workstreams; also check <PROJECT_A>/.planning/phases and <PROJECT_B>/.planning/phases you will understand -- work is going at a snails pace despite working for 12+ hours, this is why parallelism is required
```

### P37 (2026-12-27) -- Full 4-prompt + git-diff audit, gsd-core/docs/how-to upgrade & split deep dive, and agent-overwatch maintainer coding standard & version-update checklist

```text
careful check the 4 prompts i sent you earlier, check if you did what i asked; audit the changes you made fully everything from git diff to changes; mainly check <TEMP_GSD_CORE>/docs/how-to for more info especially on upgrading gsd-core and upgrading the projects that used old gsd-core -- this might also be helpful for splitting already created phases, plans, milestones; also when i said DO-AND-DONT i meant for this agent-overwatch project, a coding standard basically a checklist for whenever we make changes, so i do not have to copy paste same do and dont for updating to another version of agent-overwatch; check the research we did in gdrive you will get an idea; record my operator prompt locally and to gdrive as well
```

### P38 (2026-12-27) -- Drop-in approve-exec prompt (optional note line) & full v1.5.2 audit of all prompts/skills against AGENTS.md and GSD-Core

```text
we need one more drop-in prompt for approving and executing the agreed plan strictly per AGENTS.md and GSD-Core with an optional editable note line at the top so I can approve and add a quick note in one paste; audit all prompts and web skills thoroughly against AGENTS.md and GSD-Core, close every gap, and release cleanly as v1.5.2
```

### P39 (2026-12-27) -- Saved Info memory coding-standard audit & release approval

```text
approved, but carefully check the memory, i think it is outdated and against the coding standards
```

### P40 (2026-12-27) -- Zero hardcoded version tags in companion skills/prompts & mechanical version-tag-hits gate

```text
ok i discovered something major v1.5.1 why is this in skill and prompts? this is totally against our coding standards we just established ... yes do that [add mechanical version-tag-hits gate to build-and-check.mjs]
```

### P41 (2026-12-28) -- Add test-cache-audit prompt for ungraduated .cache/ scripts and unwired tests/* suites + check remaining companion gaps

```text
add a test-cache-audit prompt to audit ungraduated .cache/ test/proof scripts (650 found in <PROJECT_A>/.cache/ alongside tracked tests/e2e/ and tests/ui-e2e/ unwired from package.json) and check what else is required across our prompts, skills, and AGENTS.md template
```

### P42 (2026-12-28) -- Release version-tag-hits gate, test-cache-audit, fresh-pc-readiness, code-cleanup, and Rule 7 graduation kit upgrade as v1.5.3

```text
v1.5.3
```

### P43 (2026-12-28) -- 9+ hour unattended GSD failure post-mortem item-by-item (Gemini memory, Web skills/tools, GSD planning & fast/quick + local /goal templates, AGENTS.md, checklist, anti-parroting & operator-words audit)

```text
<DRIVE_POSTMORTEM_FOLDER>
<CHAT_LOGS> latest 4-6 chat transcript
i have noticed Major Failures in 9+ Hours unattended work, Horrible
both project were supposed to be completed in 6 Hours but they did not complete and fully drifted off and ignored majority of the Tasks, this happens when GSD phase Planning is not properly enforced, this happens because planning is not done, just one shotting in single turn plan+execution
lack of gsd features such as gsd-fast and gsd-quick, mentioned in web skills and no / goal creation templates in local that can be used, very horrible
and most importantly i felt like the web session is just parroting my words, instead of cross checking them, this issue i pointed out earlier operator words, in fact Majority of my operator words i said for this agent-overwatch repo is not respected, please pull local copy of it first <DRIVE_OPERATOR_WORDS_FOLDER>
lets do a post mortem item by item, gemini memory, web session skills and tools, gsd, agents.md and checklist
then commit the audit in proper manner
```

### P44 (2026-12-28) -- Sync Audit to Google Drive & Upgrade to Audit v2 (Missing /gsd-discuss-phase Root Cause & Chasing-the-Impossible Failures From Latest Docs Commits)

```text
sync to gdrive this massive audit, all this drifting happened because gsd discuss did not happen, actual requirements were not properly discussed and every sessions drifted away and started chasing the impossible, which i mentioned in the latest docs commits of both projects, check them
this is audit v2
```

### P45 (2026-12-28) -- Upgrade to Audit v3 (Iterative Self-Navigation & Live Probing -> 3-Tier GSD Routing, Systematic GSD-Core Non-Utilization Across T3 & Web, and Web Fabrication)

```text
v3 audit, i once again committed docs this time for iterative self navigation and probing for verifying and finding issues then passing improvement/diagnosis via gsd methods discuss for phase and quick while fast for simple change
the Main issues are GSD-core is not utilized by both t3 Sessions and web session, and web session outright fabricates things instead of following the GSD methods in web at least
you get the issue
```

### P46 (2026-12-28) -- Upgrade to Audit v4 (<PROJECT_A> Iterative E2E Breakthroughs, Primary 1-N Ordering, Zero-Hidden-Feature Gate, Docs Anti-Entropy & Remaining Wiring Gaps)

```text
do audit v4 for <PROJECT_A>, new doc files committed about much better e2e iterative usage
```

### P47 (2026-12-28) -- Deep Audit v5 Across Both Projects, Structured 10-20 Column Cause-Effect/Research/Operator-Words Reference Matrices in docs/reference/, & Strict Zero-Private-Info / Zero-Commit-Mention Hygiene

```text
do deep audit 5 across both <PROJECT_A> and <PROJECT_B> latest commits, also create a comprehensive 10-20 column cause-effect, online research, and operator-words compliance reference matrix in docs/reference/ covering every issue and operator directive (done earlier, removed/regressed, already here now, followed or why not, mechanical fix), and keep zero private info, zero domain fingerprints, and zero private commit mentions across all public docs
```

### P48 (2026-12-28) -- Go-ahead to implement Tracks 0-9 strictly per docs/reference/, zero hardcoded GPU/VM/project specifics (generic Web + starter templates), and #1 anti-parroting/reality-checking/web-search/countering Gemini memory mandate

```text
check the latest supervision transcripts in <CHAT_LOGS> and proceed -- you have my go-ahead to implement strictly following docs/reference/ across Tracks 0-9. Keep zero hardcoded GPU, VM, or project specifics: keep the Web supervisor plane completely generic and ship reusable starter project templates for easy initialization across any repository. Make anti-parroting, reality-checking against live state, web-searching claims, and actively countering/pushing back on wrong premises the #1 standing mandate in Gemini memory.
```
