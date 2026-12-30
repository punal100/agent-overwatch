# Operator words -- verbatim (active part 3)

Rank-1 authority continuation shard for [`operator-words.md`](operator-words.md) (`P03`-`P30`) and [`operator-words-part-2.md`](operator-words-part-2.md) (`P31`-`P48`, held below `14 KB`). Active shards roll to a new active part (`operator-words-part-4.md`, ...) around `14 KB`; entries move into `operator-words-archive/` strictly on explicit operator command (zero automatic archiving). Whenever active operator words change, commit atomically and mirror single-flight to Google Drive `docs/reference/requirements/` in the same turn.

Redaction note: personal names, private project names (`<PROJECT_A>`, `<PROJECT_B>`), local paths, hostnames, and cloud URLs/IDs are redacted for public privacy while preserving operator wording verbatim.

## Active shards

| Shard | Entries | Status |
| --- | --- | --- |
| [`operator-words.md`](operator-words.md) | `P03`-`P30` | Active |
| [`operator-words-part-2.md`](operator-words-part-2.md) | `P31`-`P48` | Active |
| `operator-words-part-3.md` (this file) | `P49+` | Active (current append target) |
| [`operator-words-recovered-part-1.md`](operator-words-recovered-part-1.md) | `O-P31`-`O-P35` (`9` entries) | Active (recovered `feat/v1.5.0`) |
| [`operator-words-recovered-part-2.md`](operator-words-recovered-part-2.md) | `O-P36`-`O-P43` (`12` entries) | Active (recovered `feat/v1.5.0`) |
| [`operator-words-recovered-part-3.md`](operator-words-recovered-part-3.md) | `O-P44`-`O-P53` (`14` entries) | Active (recovered `feat/v1.5.0`) |

---

## Active Directives (Part 3)

### P49 (2026-12-28) -- Cross-Project Second-Wave Commit & Operator-Words Audit (`CE-27`-`CE-34` / Track 10) & Go-Ahead to Encode Into `agent-overwatch` and `agent-harness`

```text
check both projects latest commits for operator words and chages, new thing uncovered

yes go ahead
```

### P50 (2026-12-28) -- Drop-In Testing & Verification Docs, Local Self-Healing Human-Like E2E Skill & Micro-UX Nitpick Standards (`CE-35` / Track 10)

```text
create drop-in generic testing-and-verification docs and a local iterative self-healing human-like simulated E2E skill incorporating micro-UX nitpicking from <EXTRA_NITPICK_README> and issues observed in <LOCAL_E2E_VIDEOS>: theme-switch UI shift, button text overflow, oversized text, and navigation ergonomics
```

### P51 (2026-12-28) -- Global Local Skill Installation, Conditional Project Upgrades & `v1.6.0` Release Authorization

```text
do both and update both projects if required
```

### P52 (2026-12-29) -- Post-Release Overnight Half-Baked/Half-Failure Audit & Track 11 Remediation (`CE-36`-`CE-45`)

```text
audit the latest two chat transcripts in <CHAT_LOGS>, Google Drive, and T3 sessions after overnight half-baked/half-failure results: stale/ignored checklist with a too-tight size constraint, iterative self-improvements bypassing or ignoring items while solving others, and @opengsd/gsd-core workflows, verifications, and correction-from-verification loops bypassed; audit and fix per docs/reference, update docs/reference with all new findings, and verify via parallel subagents
```

### P53 (2026-12-29 14:37 IST) -- `AGENTS.md` Jargon, Bloat, Repetition & Counter-Intuitive Rules Critique (`CE-46` / Track 12)

```text
i just read AGENTS.md of [managed project]
i noticed a redudant counter intiunative gaps
20% of them are jargons magic numbers such as `W019`
20% Irrelevant bloats such as `Honest ETA Rule`, `3-Tier Research & Untrusted-Input Boundary` has unncesssary words instead of being direct
20% of them are just repating stuff
30% them are So much Bad conunter stuff
only 5% are good,
remain 5% can be Project specific so much GSD Conventions we can follow instead do hardcoding
```

### P54 (2026-12-29 14:42-15:01 IST) -- Strict GSD-Core Native Auto-Generated `AGENTS.md`, Usage-Docs Compliance Audit & `docs/reference` Findings Update (`CE-46`-`CE-50` / Track 12)

```text
yes, when i say GSD-Core native it has to be that, auto generated with few handwritten only
i feel like you are not following the gsd-core usage docs as well, properly check it
continue
`docs/reference` update it with every findings
```

### P55 (2026-12-29 15:34 IST) -- Clean Commit-Message Hygiene: Omit Model Names & Private Metadata (`CE-51` / Track 12)

```text
one extra think i noticed is taht model name and other private info are being put in commit messages, which is bad
```

### P56 (2026-12-29 16:33-16:36 IST) -- Retire Redundant `agent-harness` Sibling Mirror Repo (`gsd-companion/` Inside `agent-overwatch` Is Sole Canonical Source of Truth)

```text
pradon me
`agent-overwatch and agent-harness`
why we hav this redundant `agent-harness` at what point did i ask this
when we have `agent-overwatch`
yes do it, this `agent-harness` was a typo i ment `agent-overwatch` only
```

### P57 (2026-12-29 16:56 IST) -- `v1.6.1` Release, Global Local-Skill Sync, Drive Snapshot & Dual-Project Rollout Authorization

```text
yes do the 4 and also update both projects [managed projects]
```

### P58 (2026-12-29 17:37 IST) -- Autonomous Self-Improvement `human_needed` Halt, Missing Self-Creation of Phases/Quick/Fast/Automated Tests & Autonomous GSD Operation (`CE-52`-`CE-56` / Track 13)

```text
audit the latest chat i sent <CHAT_LOGS> <DRIVE_LINK>
the main issue the sel-improvment automatic autonomous sessions is not happening it always compains human verification despite are everything elase it can do.
the latest selft creation of phases, quick and fast task are npot being done, automated testing not done why? because there is no proper / goal and skills for this human like but Autonomous gsd-core operation
```

### P59 (2026-12-29 18:01 IST) -- Same-Turn Research & Drive Sync, Drive `_AI/` & `DO-AND-DONT.md` / Deprecated `critic` Confusion, Proactive Web Sessions vs Ceremonial Prompts & Host-Repo `@opengsd/gsd-core` Init (`CE-56`-`CE-60` / Track 13)

```text
yes do that, before that update the research you just did now and for the pst 3~4 hours to sync in gdrive
now i think the frictions could be because the web session migh not be proplery seeing stuff at <DRIVE_AI_ROOT> , <DRIVE_GOALS_DOC> or the it is seeing everything and getting confused, especially the DO-AND-DONT.md which is left over state stuff which is not even supposed to be there for actual use, example it has magic numbers, even the `critic` which is deprecated and it could be the main point of conflict
as i said before lack of proper skills and gsd-core realted customizable stuff at both projects, and some place overly ridig and some place overly flexible
or it could be evan faillure on my side, that would be failing/forgetting to send this overly ceremonial outdated prompts from <DRIVE_WEB_PROMPTS_DOC>, ideally these prompts should just for for a user to see, most of the times the web session should take appropriate actions
failures could be everywhere
check <REPO_DOCS_REF> update it with every findings
update research as wel as my operator words at <DRIVE_PROJECT_MIRROR>
i am not sure if even you are following my things
so inizliae gsd-core for this repo itself update AGENTS.md point it at <REPO_DOCS_REF>
```

### P60 (2026-12-29 18:12 IST) -- Strict Live Drive `_AI/` Runtime-Only Boundary vs `Projects/agent-overwatch/` Maintainer/Archive Plane (`CE-57`-`CE-58` / Track 13)

```text
acutally this development, maintainer and archive stuff should not live is live/production _AI folder they should live only in agent-overwatch project folder because that is the actual place
```

### P61 (2026-12-29 18:50 IST) -- Lean Web-Session Handoff & Structured Google Drive Context Dump (`CE-61` / Track 13)

```text
oen extra feature i would want is when i want to switch to new sessions i would need a handoff, but handoff cant contain everything, so it has to be made Lean and the old session should context dump in gdrive
example `<SAMPLE_CONTEXT_DUMP>` this is a crude format but you get the idea
this can be a lean prompt in `<DRIVE_WEB_PROMPTS_DOC>` and can even a be a web SKILL(is this bad, not sure it could be heavy) or just as we discussed earlier just be somewhere here `<DRIVE_AI_ROOT>` and auto detect what the user wants

normally in harness the user typs slash commands for exact work example gsd commands

you get the idea
```

### P62 (2026-12-29 19:19 IST) -- Prompt-Engineering Hunch Audit, Web/Context7 Check, `delusional` Self-Improvement Research, Weird Naming Critique & Blind Test Project Transcript Eval (`CE-62`-`CE-66` / Track 14)

```text
properly check `<REPO_DOCS_REF>` it feels as if you are doing a mistake, i am not sure just a hunch
some good prompt engineering might be viloated
do web search and update if required, context7 as well
search about `delusional ` might be helpful in self imporovment i think
some naming conventions you used seems weird
i got an aidea, about abnout having a blind test project to have a session try to use the things you developed so, then check its tracnsciprt if it works creat then all good if session is behaving not as per then something is wrong
```

### P63 (2026-12-29 19:36 IST) -- Proper Naming Conventions, Host-Repo `AGENTS.md` `docs/reference` + Matrix Update & Final Google Drive Sync Mandate (`CE-65` / Track 14)

```text
need proper names,
continue
also update your AGENTS.md to always update the `docs/references` especially the `cause-effect-and-operator-words-matrix.md` and finally syncing with google drive, NOTE this this just for your project only
```

### P64 (2026-12-29 20:05 IST) -- Execution-Host Saturation & Parallel Fan-Out vs. Product Software Performance, 10x Efficiency & Codebase Reduction Without Losing Features (`CE-67` / Track 14)

```text
also add this, underutilization of provided resources(Not to be confused with Software Performance Choking and Bottleneck this is part of Performance improvment, effeciency and delusional 10x imrpovment as well as code base reduction without losing features, this is also reqruied) and lack of parallelism
check the last few messages of the latest file i added at <CHAT_LOGS> you will understand
```

### P65 (2026-12-30) -- Web Fresh-Chat Turn-1 MCP Activation Constraint

```text
small note `@LocalPC @T3 Code` or any kind of mcp does not work in first turn, they work on the second turn i have to send second message `@LocalPC @T3 Code check status` update your docs
```

Required two-turn fresh-chat bootstrap (`CE-69` / Track 14): lock project scope, skills, and handoff pointers on Turn 1, then activate MCP connectors (`@LocalPC`, `@T3 Code`, or any MCP) starting on Turn 2 (for example `@LocalPC @T3 Code check status`).

### P66 (2026-12-30) -- Blind Black-Box Testing Audit, Prompt-Engineering Check & Cited Research

```text
i got a new testing method, but it does not seem to be good, even though in theory it is pretty good, and this similar concept work bit well in one of my othe private projects several months ago

check the latest Chat files of both Two Project i added at <CHAT_LOGS> you will understand

Auidt and Analyise them

properly check <REPO_DOCS_REF>
some good prompt engineering might be viloated
do web search and update if required, context7 as well

always update the `docs/references` especially the `cause-effect-and-operator-words-matrix.md` and finally syncing with google drive, NOTE this this just for your project only
```

### P67 (2026-12-30) -- Anti-Impossible Hard-Brake, Skepticism & Zero-Parroting Enforcement

```text
check this `<project-a-chat-transcript>` last message you will understand why more time got wasted, there was no hard break or atlest some kind of skepticisim to stop the impossibke(i remember saying in my operator words to not do the impossible it is all in the other chat history)

you are just parroting my words, proplery check
```

