# Operator words -- verbatim recovered part 2 (O-P36 to O-P43)

Active recovered continuation shard (12 entries, 2026-12-24 to 2026-12-25) reconciling verbatim operator directives originally recorded on unmerged `feat/v1.5.0` into `main` under `Track 1` / `CE-08`. Canonical `O-` IDs preserve original sequence numbers without colliding with `main` `P31`-`P48`. Shards stay under `14 KB` and archive into `operator-words-archive/` strictly on explicit operator command.

Redaction note: personal names (`<OPERATOR>`), private project names (`<PROJECT_A>`, `<PROJECT_B>`, `<PROJECT_C>`), private model slugs (`<BULK_MODEL>`, `<HIGH_REASONING_MODEL>`), local tool configs (`<LOCAL_TOOL_CONFIG>`), vendor search wrappers (`<WEBSEARCH_WRAPPER>`), 3D tools (`<3D_TOOL>`), remote hostnames (`<REMOTE_HOST>`), local paths (`<REPO_ROOT>`, `<LOCAL_PATH>`), Google Drive URLs/IDs (`<DRIVE_FOLDER>`, `<DRIVE_DOC>`), and branch names (`<DEFAULT_BRANCH>`) are redacted for public privacy while preserving operator wording verbatim.

## Active shards

| Shard | Entries | Status |
| --- | --- | --- |
| [`operator-words.md`](operator-words.md) | `P03`-`P30` | Active |
| [`operator-words-part-2.md`](operator-words-part-2.md) | `P31`-`P48` | Active (current append target) |
| [`operator-words-recovered-part-1.md`](operator-words-recovered-part-1.md) | `O-P31`-`O-P35` (`9` entries) | Active (recovered `feat/v1.5.0`) |
| `operator-words-recovered-part-2.md` (this file) | `O-P36`-`O-P43` (`12` entries) | Active (recovered `feat/v1.5.0`) |
| [`operator-words-recovered-part-3.md`](operator-words-recovered-part-3.md) | `O-P44`-`O-P53` (`14` entries) | Active (recovered `feat/v1.5.0`) |

---

## Recovered Directives (Part 2: O-P36 to O-P43)

### O-P36 (2026-12-24 17:46 UTC) -- Enforce `docs/progress/todos/` parity (`sync-todo.mjs` + hardened gate) across active repos, update `agent-overwatch` `feat/v1.5.0` docs only, and document active `.mjs` scripts in `_AI/`

```text
\docs\progress\todos is this being respected by both projects

any one time fix + permanent fix?

yes do both and `gent-overwatch feat/v1.5.0` just update docs for it
also update docs here for the .mjs currently used `<DRIVE_FOLDER>`
```

### O-P36a (2026-12-24 19:00 UTC) - Question on 4x Web Tasks scheduled wakeup vs Chat Mode, recall agent-overwatch Tasks research, and confirm 08A launch

```text
question i started, visual auditor, autonomous sessions

now would you recommend i also start a 4xscehdule wakeup in a fresh TASKS Web session? that runs `Adversarial Audit & Steer (Default Loop)`?

i mean i did not do anything yet just asking, will it be good to have gemini session running in scehdeule wakup as well

check old resararch and stuff of agent overwatch i remember saying why i did not like the tasks but chats was better

so i can send this `08A -- 1-Shot Full Pre-Autonomous Sweep & Launch`? to both sessions and thats all?
```

- **Tracked in:** `docs/how-to/web-supervision-schedule.md`, `gdrive:_AI/_Prompts/08a-pre-autonomous-sweep-and-launch.md`

### O-P37 (2026-12-25 12:10 UTC) -- Full approval to execute dual-project forensic audit fixes across skills, prompts, gates, and `agent-overwatch` `v1.5.0`, updating research, operator prompts, and requirements on Google Drive

```text
<DRIVE_FOLDER>
audit these, you audit as well have have a antigravity <HIGH_REASONING_MODEL> at xhigh to audit it as well

You have my Full Approval, do as you please,
just be sure to update research, operator prompts, requirments in gdrive as well
```

### O-P38 (2026-12-25 12:42 UTC) -- Verify Gemini Web memory & [redacted framing term] prompt research via web search, audit T3 vs Web search usage, add Prompts `15` (*Let's Discuss*) & `16` (*Research & Update Docs*), and benchmark `[redacted external reference]` strictly inside research only

```text
continue, i updated the memory,
but did you websearch before? about this gemini web memory
and postive prompt engineering [redacted framing term],
also is any of our t3 session did web search and web sessions?
i need prompts for saying `lets discuss`, `you research and update the docs`
one gold standard for prompt engineerg ins [redacted external reference](<LOCAL_PATH>/[redacted external reference], which i mentioned many many times). dont mention it in any memory, or skills, just as part of research only
```

### O-P39 (2026-12-25 13:51 UTC) -- multi-turn discussion and research prompts directive

```text
what next to do?
you gave 1 turn prompts which is good, need also multi trun prompts, i will be discussing in multi turns, you already saw how i did my discissions yes?
```

### O-P40 (2026-12-25 14:15 UTC) - Option B folder-per-TODO progress layout, non-mandatory parallel research/plan subagents, opt-in verification/summary, Max-1 queue interrupt/force-send, and Drive v7/v8 + both-project migration (verbatim backfill replacing prior paraphrase)

```text
lets discuss/research

question is there currently any way to produce research files and plan files without starting any coding, similar to gsd-core

i know i previously used this heavy research + planning + verification but it was too cumbersome heavy and counter intuative

But can we have it at `<LOCAL_PATH>` in a sub folder with sub folders of the plans and research associated to spcific todo, requirment and operator words

but not like `<LOCAL_PATH>` or like `<LOCAL_PATH>` they are previus retired ones, So heavy and They filled 800K Context in single turn, so bad

also i dont remember telling you to start work on feat/1.5.0 just to create .mjs thats all

option b seems good, dont mind migrating

but remember this planning and research is not mandatory, but a subagent can do it parallely instead of waiting for one task to complete and even do it parallely while work is going ok,

`verification` and `summary` are heavy so these are completely optional just a lean over the top is enough, but a user can explicitly ask for it if required

lets discuss/research more

so basicall you need to do two things

create updated .mjs, update prompts in the drive

update AGENTS.md of both project, then migrate to latest progress folder format

for most part you can use t3 sessions

this is max 10 minutes work

main thing all the verions os webskill prompts need to be updated in the gdrive proplery, in the gdrve as well sync the agent-overwatch gdrive as well

also i noticed one thing a session had 13+ steered prompts waithing but but yet conumed had to manually delete them, so in that case there should be some way to inturrupt and force send prompt this could also be a cuase for the 5+ hours wasted last night work
```

- **Tracked in:** `harness/tools/sync-todo.mjs`, `gdrive:_AI/_Prompts/` (`v8` `17A`/`17B`), `gdrive:_AI/_Web-Skills/` (`v7`)

### O-P40a (2026-12-25 15:30 UTC) - Full approval with queued-steer caution, merge verification, and strict privacy/research-only/no-pink-elephant merge hygiene

```text
You have my Full Approval, do as you please,

steering might now take affect immediately or they might get queued indefinitely, so choose wisely, More sessions are much appreciated

continue,

I hope they are merged to `<DEFAULT_BRANCH>` and `<DEFAULT_BRANCH>`

continue,

Just make sure private info, researcy only info especially gsd-core and irrelevant agent-overwatch word and other pink elephant bad prompt engineering words not commited and merged
```

- **Tracked in:** `gdrive:_AI/_Web-Skills/t3-code-agent/SKILL.md`, `harness/tools/privacy-scan.mjs`

### O-P41 (2026-12-25 17:04 UTC) -- Option 1 hold on agent-overwatch, record verbatim operator words, and archive uploaded trusted goal prompts in Drive research

```text
i dont remember asking for agent-overwatch yet
what task did i give you, can you check my operator words
did you record my words and sync them yet?

option 1, and update docs with my operator words in agent-overwatch
also check this prompt.md i uploaded save it in data or research or something,
I trusted this goal for a session, because it automatically started and managed seperate sessions as well as many subagents, got the work done,
but it was for gsd-core type work flow
```

- **Tracked in:** `gdrive:_AI/_Prompts/`, `gdrive:_AI/_Web-Skills/`, `docs/progress/REQUIREMENTS.md`

### O-P42 (2026-12-25 17:28 UTC) -- Discuss adopting trusted goal-prompt architecture via .mjs helper, co-located templates, clean rotation, and cross-checked targeted plans while keeping agent-overwatch parked

```text
lets discuss on how it can be adopted , do we need to update web skills?
do create .mjs helper create created goal that can be used to start sessions, how does rotation work, same auto creation of goals with no bloat?
this template prompts will it live near the .mjs so it can use to create the /goal prompts?

park the `agent-overwatch` just update the docs
then lets continue discussing
the prompts i sent you are time tested and works great, with zero drifts, because main requiremts are put in as refeence, so the goal checks files about what to check, for example
dont let VM go unused,but currently VM went unused many many times, in  the method i used if always cross checks what is the status
basically `<DRIVE_DOC>` + specific targeted checks specified in a todo or some plan file i think not sure
```

- **Tracked in:** `gdrive:_AI/_Prompts/`, `gdrive:_AI/_Web-Skills/`, `docs/progress/REQUIREMENTS.md`

### O-P42a (2026-12-25 18:10 UTC) - Option B + top-level STATUS.md with per-TODO status inside TODO subfolder, drop ceremony bloat, Path A + sync all to Drive

```text
1.  Option B seems clean
2.  existing is lean and good enough, but some top level simple status.md at `\docs\progress` will be good, actual status per todo will be in the todo sub folder per todo
3.  yes
4.  no need for those ceremony they only bloat

Path A seems good

yes all should be synced to gdrive
```

- **Tracked in:** `gdrive:_AI/_Prompts/` (`STATUS.md` + `todos/pending/<slug>/status.md`), `gdrive:_AI/_Web-Skills/`

### O-P42b (2026-12-25 19:15 UTC) - Requirements forgotten when tracked only as raw operator words without REQUIREMENTS.md/assumptions; Requirements Reconstruction prompt; cross-project parity check

```text
Check, also i am cleaning up , issue everything i said is forgotted by the web session because they are not proplery trackedaas requiremnts ony as raw words, even assumptions is not updated `<DRIVE_FOLDER>`

i told the web session this

~~~

where are the yesterday's and today's eaerly morning 1AM prompts in gdrive?

~~~

~~~

read all the prompts, i talked about 8) stage and multi 20+ methods and asked why they were not followed

what i dont understand is there is no REQUIREMENTS.md and completeted todos, etc

ony operator words thats all,

this is much better `<LOCAL_PATH>`

you keep forgeting my requirments

~~~

~~~

first of all create requirments properly, so many missing sub folders, like is is missing what i want the requirments i given, etc, check everything cross check everything

proplerly create documents

such that those are not lost again and again

~~~

Yes do that

also i got prompt for this the session just told me this
[pasted multi-KB prompt template omitted per boilerplate rule]

check status,

I assume agent-overwatch also needs same docs update

i assume you did everything we discused for the past 1~3 hours

and both `<PROJECT_A>` and `<PROJECT_B>` have updated .mjs, folder structure, prompts templates, docs, AGENTS.md, etc all merged to current branch
```

- **Tracked in:** `gdrive:_AI/_Prompts/02b-requirements-reconstruction-and-audit.md`, `gdrive:_AI/_Prompts/scripts/check-docs-parity.mjs`

### O-P43 (2026-12-25 19:54 UTC) -- Scope clarification: update Drive _AI folder, record operator words in agent-overwatch only, and update both active projects to latest methods

```text
why do you leep bringing up`agent-overwatch`? i did not ask you to do that
all i asked you to do is update the _AI Folder in gdrive, update operator words in agent-overwatch
and update both project to use our latest methods
```

- **Tracked in:** `gdrive:_AI/_Prompts/`, `gdrive:_AI/_Web-Skills/`, `docs/progress/REQUIREMENTS.md`
