# Operator words -- verbatim recovered part 1 (O-P31 to O-P35)

Active recovered continuation shard (9 entries, 2026-12-19 to 2026-12-24) reconciling verbatim operator directives originally recorded on unmerged `feat/v1.5.0` into `main` under `Track 1` / `CE-08`. Canonical `O-` IDs preserve original sequence numbers without colliding with `main` `P31`-`P48`. Shards stay under `14 KB` and archive into `operator-words-archive/` strictly on explicit operator command.

Redaction note: personal names (`<OPERATOR>`), private project names (`<PROJECT_A>`, `<PROJECT_B>`, `<PROJECT_C>`), private model slugs (`<BULK_MODEL>`, `<HIGH_REASONING_MODEL>`), local tool configs (`<LOCAL_TOOL_CONFIG>`), vendor search wrappers (`<WEBSEARCH_WRAPPER>`), 3D tools (`<3D_TOOL>`), remote hostnames (`<REMOTE_HOST>`), local paths (`<REPO_ROOT>`, `<LOCAL_PATH>`), Google Drive URLs/IDs (`<DRIVE_FOLDER>`, `<DRIVE_DOC>`), and branch names (`<DEFAULT_BRANCH>`) are redacted for public privacy while preserving operator wording verbatim.

## Active shards

| Shard | Entries | Status |
| --- | --- | --- |
| [`operator-words.md`](operator-words.md) | `P03`-`P30` | Active |
| [`operator-words-part-2.md`](operator-words-part-2.md) | `P31`-`P48` | Active (current append target) |
| `operator-words-recovered-part-1.md` (this file) | `O-P31`-`O-P35` (`9` entries) | Active (recovered `feat/v1.5.0`) |
| [`operator-words-recovered-part-2.md`](operator-words-recovered-part-2.md) | `O-P36`-`O-P43` (`12` entries) | Active (recovered `feat/v1.5.0`) |
| [`operator-words-recovered-part-3.md`](operator-words-recovered-part-3.md) | `O-P44`-`O-P53` (`14` entries) | Active (recovered `feat/v1.5.0`) |

---

## Recovered Directives (Part 1: O-P31 to O-P35)

### O-P31 (2026-12-19 16:53 UTC) -- v1.5.0 P31 prompting style shift directive

```text
check <PROJECT_A>'s  gdrive and prompts, lets switching our prompting styles
see the promts i sent and what response i got, so you get an idea of what way we should change
first start v1.5.0
```

### O-P31a (2026-12-20 to 2026-12-22 UTC) - Better project-agnostic prompts, positive/delusional prompt research, Drive v1/v2 subfolder split, and autonomous handoff/goal creation prompts

```text
can you give me better prompts to use instead of these old ones?
[pasted multi-KB prompt template omitted per boilerplate rule]

just to be sure

Check online for good pratcies, good promtp enginer, possitive promts and mainly delusuional prompts

check then give me updated prompts

put those project agnostic prompts here <DRIVE_FOLDER>

i had Mixed Results when using them, at time there was not an exact promt i needed, and some prompt i needed came with extra unncessary bagage

i will tell you the results once you initialized that drive folder

<DRIVE_FOLDER>

Chese these, Look at todays last 5 Messages and yesterdays night and Day before days early morning/nights messages mainly

you wil understad,

I know the Files are shared too Too big

yes Create V2 in different subfolder,

put current in s v1 subfolder

and 1 more prompt fhat doing things autonomously withouty any intervensions basically handing off to a T3 Session and mainly goal creation for whem i am ask i did `use this if applicable` this right so give me a prompt or 2 for for this
```

- **Tracked in:** `gdrive:_AI/_Prompts/` (`v1`/`v2`), `gdrive:_AI/_Prompts/feedback-log.md`

### O-P31b (2026-12-22 UTC) - Check updating Web Skills, research positive/auditing/skeptical prompting for v3, and move Raw folder into _AI

```text
would the skills here and <DRIVE_FOLDER> needs updating?

because we update any of these, check online webearch about positive prompt engineering, auditing, skeptical,etc stuff i said this many times i forogot which ones again

if reqired ou can make V3 of the prompts we just made now

first the folder we used `Raw` is it good? should it be renamed and moved to somewhere?
```

- **Tracked in:** `gdrive:_AI/_Prompts/` (`v3`), `gdrive:_AI/_Web-Skills/`

### O-P32 (2026-12-22 12:39 UTC) -- v1.5.0 P32 strict Man-in-the-Loop vs AFK separation, version-free root prompts, 2026 positive/auditing standards, and AGENTS.md templates

```text
Done,
i got a question
i send Prompt 2 Then prompt 1 yes?
for checking stuff then sending steers?

prompt 1 does not catch issues, prompt 2 catches issues but prompt 2 does not steer only prompt 1 does
do you see the issue?

i am not AFK 24/7

yes update,
for the most part i am not afk, as you seen there is man in the loop

so afk and man in the loop parts are strictly seperate

you put `Man-in-the-Loop` and `afk` in the prompt itself, is it required? isnt it jut baggage

yes also i sent that prompt to the chat updating the web skils
seems like yo uneed to make v4 of the prompt int he folder then copy it to prompts folder, while putting the previous versions in Archive, because a agent should not be looking at magic numbers

yes update, i sent your prompt to the chat so it updated as well the web skills
but i am confused why the magic numbers v1,v,2,v3 in the prompts folder directly instead of a Verson folder
prompts should just diretly show the prompts, so if a gents want to see it it has to see the prompt not magic number

does our agents.md at both project need any changes?

yes update and commit
but just to be sure websearch for
check online webearch about positive prompt engineering, auditing, skeptical,etc stuff i said this many times i forogot which ones again

and put example AGENTS.md for Different types of projects in the same _Prompts folder
```

### O-P33 (2026-12-22 12:39 UTC) -- v1.5.0 P33 T3 Code only, agent-side domain naming, rotation trigger audit, pruning unused .mjs scripts, and recording today's updates in agent-overwatch

```text
when you audited the chat transcript, did it feel like AGENTS.md not being followed by any of the T3 Sessions?

Update both projects,
dont mentioned opencode or antigravity, because we use T3Code only
`Stop putting` i Dont put those the web session did this and t3 Sessions did it as well when starting other sessions
audit this mainly `<downstream-project>/docs/progress`

fix both <PROJECT_C> and <PROJECT_B>
i am at the keyboard yes pause that afk schedulers, but my question is why autoration did not happen?

what .mjs both projects use, <PROJECT_A> and <PROJECT_B>,
and are they being used?

prune them and commit
only the useful shold be used, based on the conversation we just add for the past 5~15 messages i sent you

what ever we spoke today and stuff we did update agent-harness, next time i might update the project as wlel
my operator words verbatim, i said a lot today
```

### O-P33a (2026-12-22 UTC) - Usage README for _Prompts, keep external reference out of downstream projects (research/docs only), audit .mjs usage, and modularize bloated progress docs

```text
now lets move on from agent-overwatch, back to what we were discussing

you have read my chat history and did works,

now the question is

how do i use it, you have see me how i use yes?so give me usage instructions proper methods, like i ask question dicussions etc so you need to update in `<DRIVE_FOLDER>` for a readme.md or how to use or something

check `<LOCAL_PATH>` for gold standards of postve prompt engineering, and good usage of .mjs

then is .mjs not needed for our <PROJECT_A> and <PROJECT_B> projects?

it sees like its is not being proplery used

why i say this is because `<LOCAL_PATH>` is bloated, prompt inferecnes but be a folder with sub folders, instead it is one big bloated file with many many magic numbers

requirments to me look somewaht bloated

TODO Seems under used

i hope you did not mention gsd-core in the both projects, because it is dead weight

but you can mention in docs of <DRIVE_FOLDER> so it can be used to make better version of what .mjs and stuff needed
```

- **Tracked in:** `gdrive:_AI/_Prompts/README.md`, `gdrive:Projects/agent-overwatch/docs/decisions/2026-12-22-lean-mjs-gates-and-gsd-core-patterns.md`

### O-P33b (2026-12-22 UTC) - Check stale Antigravity/OpenCode skills rotting T3 context, disable drifts, websearch best practices, and verify Gemini Memory doc

```text
[screenshot attached]
many of the projects have these skills in antigravity i dont know if they are context rotting in t3

can you check

cleanup(if possible disable) stale and dritfs

also check opencode same issue

do webearch on how to do better

did you forgot `<DRIVE_DOC>` or no change is needed
```

- **Tracked in:** `gdrive:_AI/_Web-Skills/INSTRUCTIONS-FOR-GEMINI.md`, global/repo skills cleanup (`2026-12-22`)

### O-P34 (2026-12-24 10:20 UTC) -- v1.5.0 P34 project-agnostic prompts, zero magic/UI baggage, T3 skills verdict, Graphify audit, Dec 23-24 dual-harness audits, autonomous naming, and lean Memory

```text
what about websession handoff is no seperate prompt needed

yes add prompts i need,
before that check <DRIVE_FOLDER> others on how i want to use or did not use proplery  or something

verify
`No dedicated recovery prompt after quota` this is not a issue,
`No dedicated UI/UX visual & E2E video audit prompt` for auditing i have to paste the images/videos directly, so not an issue, eithery way the T3 Sessions will audit it, i just need to recheck it
yes `Narrow prompts invited self-patting & local testing collided with background work` this is issue but a broad issue, not sure how this can be fixed

again you are going very focused, gpu, cpu, vm this should not be

Rotate out of a long chat (paste in old chat) does not have proper @  at start and looks incomplete

what is this `Mode 1` mangic number

yes,
and should we create t3 Skills for use? or is it extra boilerplate

just to be sure audit both <DRIVE_FOLDER>

it generated this, why this unnecessary User instruction thing embedded in prompt here `open in a brand-new chat; use Always allow on Turn 1`?
either way no Tool Calls will worn in Turn 1, only on the second turn

i have been working on both projects extensively
now tell me will https://github.com/Graphify-Labs/graphify help or is it just extra boilerplate?
check git history and gdrive docs of both projects

then check best prompt engineering practices and graphify opinions etc

audit this <DRIVE_FOLDER>

record your findings/research in agent-overwatch gdrive
and then do audit for this <DRIVE_FOLDER> and research put in resrach once again

lets discuss one by one,
and why you think you need to do the changes

also lets talk about `memory`

1. skills + AGENTS.md is good
2. agents.md hardening i think, but has to be lean
3. unavoidable, cant to anything about it
4. for web i think memory can fix it, but it is more of a Model problem, no amout of prompt engineering can fix it
5. this AFK supervisor naming is bad, just a autonomous and manual(no need to mention, it is implied)
meomory needs a few more things, but not a bloated mess

first update the researcha and operator words in gdrive
and give your opinion
```

### O-P35 (2026-12-24 17:04 UTC) -- _AI/ next-version audit & iteration, Path A + full-strength ALL-PROMPTS.md + lean supervisor-workflows, visual auditor (13A/B), settled-thread audit & docs-ledger archive (14A/B), and AGENTS.md hardening

```text
check and confir then <DRIVE_FOLDER> and update for next version

before i update, audit the changes you made check online websearch

do the next version of it, lets keep iterating
check online web search

again you are jumping the gun, we are supposed to audit and iterate

so compared to what web skills we are using and the version you mean how much is the difference in size?
and did you omit many things what which i said in operator prompts
what about gemini memeory

first tell me what skllls will be in Web and how will they be used
because it seems you are confused

yes, now i need few more prompts in the ALL-PROMPTS

when you audited the chat history, last night i copy pasted 5 prompts one by one, it felt like friction

1. need multiple prompt for it
2. single shot is also good, so multiple variants for it is better
3. the ALL-PROMPTS.md is important dont shrink it down, because i dont tust the supervisor-workflows and the prompts in all prompts work together with supervisor workflows i think, or is it redundant, regarding this lets discuss

PATH B is strong but i want PATH A as well
so prompts in files and well as a single file `ALL-PROMPTS.md` for all the prompts is Very good
Supervisor-worflows can be made Lean instead
update `<DRIVE_FOLDER>` to latest and put old versions to archive
once done give me prompt to update in new chat the skills here, once that is done we will update AGENTS.md of both projects

i have not yet sent your prompt, nor updated the memory
one thing, a prompt for starting a supervisor audit the transcript i sent you in gdrive earlier
you will understand what i mean by that, a verifier, auditor, skeptical and visually checking results session

do as you please
and one more prompt for deleting or archiving old settled threads of the project, but keeping track of them in docs about what they did and what there were supposed to do, if succesful or not
before deleting and archiving, another prompt for auditing the settled sessions

Done, Check and tell me what next to do

you fix it and commit the uncommited things regarding this
```
