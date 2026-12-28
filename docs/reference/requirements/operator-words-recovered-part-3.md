# Operator words -- verbatim recovered part 3 (O-P44 to O-P53)

Active recovered continuation shard (14 entries, 2026-12-25 to 2026-12-26) reconciling verbatim operator directives originally recorded on unmerged `feat/v1.5.0` into `main` under `Track 1` / `CE-08`. Canonical `O-` IDs preserve original sequence numbers without colliding with `main` `P31`-`P48`. Shards stay under `14 KB` and archive into `operator-words-archive/` strictly on explicit operator command.

Redaction note: personal names (`<OPERATOR>`), private project names (`<PROJECT_A>`, `<PROJECT_B>`, `<PROJECT_C>`), private model slugs (`<BULK_MODEL>`, `<HIGH_REASONING_MODEL>`), local tool configs (`<LOCAL_TOOL_CONFIG>`), vendor search wrappers (`<WEBSEARCH_WRAPPER>`), 3D tools (`<3D_TOOL>`), remote hostnames (`<REMOTE_HOST>`), local paths (`<REPO_ROOT>`, `<LOCAL_PATH>`), Google Drive URLs/IDs (`<DRIVE_FOLDER>`, `<DRIVE_DOC>`), and branch names (`<DEFAULT_BRANCH>`) are redacted for public privacy while preserving operator wording verbatim.

## Active shards

| Shard | Entries | Status |
| --- | --- | --- |
| [`operator-words.md`](operator-words.md) | `P03`-`P30` | Active |
| [`operator-words-part-2.md`](operator-words-part-2.md) | `P31`-`P48` | Active (current append target) |
| [`operator-words-recovered-part-1.md`](operator-words-recovered-part-1.md) | `O-P31`-`O-P35` (`9` entries) | Active (recovered `feat/v1.5.0`) |
| [`operator-words-recovered-part-2.md`](operator-words-recovered-part-2.md) | `O-P36`-`O-P43` (`12` entries) | Active (recovered `feat/v1.5.0`) |
| `operator-words-recovered-part-3.md` (this file) | `O-P44`-`O-P53` (`14` entries) | Active (recovered `feat/v1.5.0`) |

---

## Recovered Directives (Part 3: O-P44 to O-P53)

### O-P44 (2026-12-25 20:29 UTC) -- Update Drive _AI prompts with 2-4 new workflow prompts, refresh and organize agent-overwatch Drive research/operator-words, and tailor both project checklists with operator directives and docs updating

```text
firs you need to update `<DRIVE_FOLDER>`  mainly new 2~4 prompts for ALL-PROMPTS.md for this i think
Then update operator prompts, research and organize `<DRIVE_FOLDER>`

just to be sure check both my projects operator prompts to know what exact custom tailored instruction to add to both projects
one general check list would be to having docs updating
```

- **Tracked in:** `gdrive:_AI/_Prompts/`, `gdrive:_AI/_Web-Skills/`, `docs/progress/REQUIREMENTS.md`

### O-P44a (2026-12-25 20:55 UTC) - Default CHECKLIST.md readiness, 08A autonomous launch with visual skeptical verifier + auto-rotating coordinator, Web Skills/Memory update staging, and CHECKLIST verification

```text
anywya prompt i need to send to both projects?

because i need to start autonomous session with the main checklist,

is Default checklist done created? like checking the todos, requirments, visual auditing, checking results, basic general stuff, etc

yes

and i assueme updated ALL-PROMPTS.md so i can send the `08A -- 1-Shot Full Pre-Autonomous Sweep & Launch` so everythng runs autonomoulsy with visual skeptical verifier and main supervisor session that auto rotatates with proper goal managing all other sessions?

does webskill and memory need any update?

you stage first then i send that prompt to a fresh session o ryou give me new prompt

check the T3 Session and google drive update that was done for auditing old operator words and requirment,

for both projects CHECKLIST.md was updated, now can i send the prompt 8A
```

- **Tracked in:** `gdrive:_AI/_Prompts/` (`v12` `08A`/`08B`, `scripts/CHECKLIST.md`), `gdrive:_AI/_Web-Skills/` (`v10`)

### O-P44b (2026-12-25 21:45 UTC) - 6-hour deadline with full VM saturation (1 session per VM, 10-min retry + temporary offload), skeptical visual verification, <BULK_MODEL> parallel load spread, and zero idle sessions (parallel research/planning)

```text
pc-dev-workspace project-drive-sync

LocalPC T3 Code

you check and tell me,

i added more requirements, need done in 6 Hours, all assigned VMs fully Saturated, individual session assigned to each vms, if vm is unavailable wait 10 minutes and try again, then again and again until it comes, in the mean time offload it to other vm temporarily to not be ideling

basically CHECKLIST.md has to be respected, visually verify results, skeptical never trust text results blindly

spin up Many Parallel sessions, this time use <BULK_MODEL> as well to spread the load

No Sessions IDLE, if work cant be done parallelly at the lest they should be doing research and planning parallelly

Can i send prompt 8A wit this above prompt as well?
```

- **Tracked in:** `gdrive:_AI/_Prompts/scripts/check-idle-and-model-cap.mjs`, `gdrive:_AI/_Prompts/scripts/CHECKLIST.md`

### O-P44c (2026-12-25 22:05 UTC) - Question on Skeptical Visual Auditor cadence as new results arrive every 30-40 minutes vs 6-hour wakeup

```text
T3 Code LocalPC

done, but i got a question

will the skeptical auditor run after ever results that is recevied, schedule wakup will wakeup a 6 hours session but what but this skeptical visual audior, rouhgly every 30~40 minutes new results are comming
```

- **Tracked in:** `gdrive:_AI/_Prompts/scripts/templates/visual-auditor.md`, `gdrive:_AI/_Prompts/13a-launch-visual-auditor.md`

### O-P44d (2026-12-26 07:38 UTC) - Audit dual-harness transcripts and past 14h T3 sessions against prompt.md advice, sync audit to Drive, and approve full v13/v11 rollout

```text
you audit <DRIVE_FOLDER> and have a dedicated session audit these and the T3 Sessions that Ran for the past 14 Hours,

I feel like the `prompt.md` advive i gave you earlier was not used much, so much gaps that i have to manually tell them

check status, the audit is complete

sync the audit to gdrive

all
```

- **Tracked in:** `gdrive:Projects/agent-overwatch/research/2026-12-26-dual-harness-14h-forensic-and-prompt-md-gap-audit.md`, `gdrive:_AI/_Prompts/` (`v13`), `gdrive:_AI/_Web-Skills/` (`v11`)

### O-P45 (2026-12-26 09:04 UTC) -- Two-week bottleneck post-mortem discussion: Web coordination, human coordination, T3 compliance, and aggressive archiving of requirements

```text
Status,
also lets discuss a bit
for the past 2 weeks what is the bottleneck was it the gemini web mainly coordinating and lack of actual human coordinating or the t3 sessions not following agents.md and previous instructions or aggresive archiving or requiments
```

- **Tracked in:** `gdrive:Projects/agent-overwatch/research/2026-12-26-dual-harness-14h-forensic-and-prompt-md-gap-audit.md`, `gdrive:_AI/_Prompts/` (v13 mechanical gates)

### O-P46 (2026-12-26 09:22 UTC) -- Core root-cause correction: aggressive archiving of incomplete requirements is the main issue, human reduced to linting instead of testing, Web intended as direct coordinator replacement, zero pink-elephant tool references, and verbatim operator-words capture

```text
`The Approval-Click Tax` is not the Issue, Why even is `Read_Image` part of the Web_Skills i Specifically told to remove it, dont want pink elephant situation
Aggressive archiving is the Main Issue despite not having the requirements completed
my human involvement got reduced to linting, instead of being a tester

the reason i started using web is because i thought it was a good direct coordinator replacement for my Normal Sessional which i used as direct coordinator and talked to it

please record my operator words, i think you missed a lot of them
```

- **Tracked in:** `gdrive:_AI/_Prompts/scripts/check-docs-parity.mjs` (v13 anti-premature-archiving gate), `gdrive:_AI/_Prompts/` (v13), `gdrive:_AI/_Web-Skills/` (v11)

### O-P47 (2026-12-26 10:28 UTC) -- Dedicated `docs/progress/audits/` (+ `archive/audits/`) subfolder standard for audits and verifier reports, and manual placement of the 2026-12-26 UI/UX audit

```text
check status,
Question i did audit like this <LOCAL_PATH>
can there a audit/verifier sub folder?

yes do it, you also manually place that audit that i generated in the new format
```

- **Tracked in:** `gdrive:_AI/_Prompts/` (`v13` `docs/progress/audits/` + `archive/audits/`), `gdrive:_AI/_Web-Skills/` (`v11`), `gdrive:_AI/_Prompts/scripts/check-docs-parity.mjs`

### O-P48 (2026-12-26 10:54 UTC) -- Upload UI/UX audit, fix proposals, and reusable audit process as data/research to `agent-overwatch` Drive and run next Prompts/Web-Skills rollout (`v14`/`v12`) for UI/UX visual auditing & nitpicking (not `agent-overwatch v1.5.0`)

```text
check the audit folder gain nfew files added and also check this <LOCAL_PATH>
update my operator words and upload these as data and research in the agent-overwatch folder,
and continue work, this will be for UI/UX visual auditing, nitpicking stuff the issue we have been having for the pat 4 days
do next rollout, not agent-overatch v5
```

- **Tracked in:** `gdrive:Projects/agent-overwatch/research/2026-12-26-ui-ux-and-requirements-nitpick-audit-process.md`, `gdrive:Projects/agent-overwatch/data/2026-12-26-ui-ux-audit-case-study/`, `gdrive:_AI/_Prompts/` (`v14`), `gdrive:_AI/_Web-Skills/` (`v12`)

### O-P49 (2026-12-26 12:48 UTC) -- <BULK_MODEL> variant must be `max` (never `xhigh`) + `.gitignored` per-role local model-routing config for agents

```text
xhigh for <BULK_MODEL>? it should only be max
this mistake should not happen, there should be some sort of .gitignored "<LOCAL_TOOL_CONFIG>" for agents to use
```

- **Tracked in:** `docs/progress/REQUIREMENTS.md` (pending model-routing config promotion), `gdrive:_AI/_Prompts/` (next routing config rule), `gdrive:_AI/_Web-Skills/` (next routing config rule)

### O-P50 (2026-12-26 13:14 UTC) -- Per-project `.gitignored` model catalogue in all projects (not a one-off)

```text
when i shared the path, i meant i want something in both projects, a model catalouge for holding models to use, not just one off
```

- **Tracked in:** `docs/progress/REQUIREMENTS.md` (pending per-project `.gitignored` model catalogue rollout), `gdrive:_AI/_Prompts/` (bootstrap & role-routing kit), `gdrive:_AI/_Web-Skills/` (`t3-code-agent` & `pc-dev-workspace`)

### O-P51 (2026-12-26 13:29 UTC) -- Use simple `.gitignored` `.agents/models.json` catalogue & stop over-engineered multi-hour critic pipelines

```text
for model catalogue .agents folder can be used with a file .gitignored, the most simple method
now you take over,

you know why i did nto want you to do agent-harness 1.5? this over engineered time wasting effort, thats why
and again you did it
despite me giveingyou all the details ,prompts data and spoonfeedingm you outright did whiat i explicilty told you not to
```

- **Tracked in:** `.agents/models.json` (`.gitignore` across active repos), `gdrive:_AI/_Prompts/` (`v14` `CHECKLIST.md` & `20-bootstrap-project-workflow-kit.md`), `gdrive:_AI/_Web-Skills/` (`v12` `t3-code-agent/SKILL.md`)

### O-P52 (2026-12-26 14:22 UTC) -- Reject bloated/magic-number/version-polluted skills; rebuild clean positive-prompt-engineering skills in `.temp/Staging` for manual review

```text
Very Horrible, no wonder the workflow is Failing,
The web skills you created Utterly bad

check my previous operator prompts on goon prompt engineering
why magic numbers Internal IDs, what is this `v14`? that tis just internal versioning old versions just gets archived

Half a day to make convoluted mess?
just make all the skills at `<LOCAL_PATH>`
i willmanually check and approve them
```

- **Tracked in:** `gdrive:_AI/_Web-Skills/` (published 15-file positive-framed skill set; prior root archived under `archive/v12/`), `gdrive:Projects/agent-overwatch/research/2026-12-26-web-skills-positive-prompt-engineering-refactor.md`, `gdrive:Projects/agent-overwatch/docs/decisions/2026-12-26-clean-web-skills-and-simple-model-catalogue.md`

### O-P53 (2026-12-26 15:51 UTC) -- Publish rebuilt `_Prompts/`, archive `v14`, and design local-PC orchestrator skill with base (local) + derived (web) prompt copies

```text
looks good to me, yes you can archive the older ones
check the latest 2 files i uploaded at `<DRIVE_FOLDER>` specifically the last 2 back and forth transcript to understand this new requirment

i want these prompts as usables ones in local pc similar to how it is usable in web, such that a orchestrator session can use them similar to how a web session uses it, i think somewhere in a Very Lean SKILL.md with these prompts as files in the same skill folder
so now we will have 2 copies of these prompts one base prompt that is for local session usage, second web prompt that is slightly derived from base
how do you like my idea
```

- **Tracked in:** `gdrive:_AI/_Prompts/` (published rebuilt 68-file kit; prior root archived under `archive/v14/`), `docs/progress/REQUIREMENTS.md` (pending local-PC orchestrator prompt-skill + base/web derived layout design approval)
