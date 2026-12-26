# Web Skills Refactor: Positive Prompt Engineering, Zero Magic Numbers & Single-Owner Progressive Disclosure

- **Date (UTC):** `2026-12-26T15:05Z`
- **Scope:** Global Web Skills export (`_AI/_Web-Skills/`), audited against three weeks of operator directives (`P01`–`P52`) and 2025–2026 empirical prompt/context-engineering literature.
- **Status:** Approved by operator after manual review of staged files and published to the shared Web skills root (`_AI/_Web-Skills/`, with prior active root archived cleanly under `archive/v12/`).

## 1. Root-Cause Postmortem of Prior Skill Drift

Across rapid rollout iterations, the standing Web skills drifted into `32` files carrying dense, telegraphic walls of text that directly contradicted earlier operator directives (`P16`, `P17`, `P20`, `P21`, `P32`, `P33`, `P34`, `P40`, `P46`, `P51`, `P52`):

1. **Internal version pollution (`P16`, `P32`, `P52`):** Active skill headers, descriptions, and Saved Info repeated internal rollout labels (`v14`, `v12`) and archive history instead of stating the active standard cleanly while keeping old snapshots strictly inside `archive/`.
2. **Magic-number and error-code walls (`P20`, `P34`, `P52`):** Prose duplicated mechanical script thresholds (`4,096 B`, `16,384 B`, `4,500`, `45 KB`, `700/800/900/1,000`, `1200000`/`1800000`), positional prompt IDs (`00`–`20`, `11b`, `08A/B/C`, `18A/B`), and `SCREAMING_SNAKE_CASE` error codes already enforced by executable `.mjs` gates.
3. **Pink Elephant & workflow negation leakage (`P31a/b`, `P32`, `P38`, `P46`):** Standing skills accumulated bare negation lists and retired tool/provider names (`Read_Image`, `AFK`, `Man-in-the-Loop`, `delusional`, legacy harness/provider names) in high-attention opening and closing slots.
4. **Cross-skill duplication & bloated routing (`P17`, `P21`, `P25`):** `supervisor-workflows` expanded to `20` repetitive reference files restating rotation, Drive sync, and gate rules already owned by companion skills; `pc-dev-workspace/references/quality-gates.md` grew past `33 KB`.
5. **Directive regressions (`P40`, `P49`–`P51`):** Forced mandatory `research.md` + `plan.md` ceremony on every pending TODO contradicted `P40` (optional when straightforward, parallelizable via subagent, opt-in `verification.md`/`summary.md`), while model routing needed simple gitignored `.agents/models.json` catalogues instead of heavy multi-hour critic pipelines.

## 2. Empirical Prompt & Context-Engineering Pillars Applied

- **Positive workflow framing vs. crisp hard-safety boundaries:** Vrabcová et al. (*Negation: A Pink Elephant in the Large Language Models' Room?*, EMNLP 2025 Findings, `arXiv:2503.22395v2`) and *Feedback That Backfires* (`arXiv:2608.23651v1`, Aug 2026) show negation tokens and verbatim failure forms underperform positive action phrasing. Routine workflows, routing, and style rules use positive framing; crisp `Never` lines are reserved strictly for non-negotiable irreversible safety and privacy boundaries (`0`–`1` per `SKILL.md`).
- **Lean always-loaded bodies & single-hop progressive disclosure:** UFMG/SCAM (`arXiv:2606.15828v5`) identifies Lint Leakage, Context Bloat, Skill Leakage, Conflicting Instructions, Init Fossilization, and Blind References as primary instruction smells; ETH Zurich (`arXiv:2602.11988`) shows bloated always-on context raises cost `20–23%` and degrades solve rates. Every rebuilt `SKILL.md` stays `27`–`55` lines (`2.7`–`6.4 KB`) with annotated single-hop `references/*.md` pointers.
- **Primacy/recency discipline:** Grounded in Liu et al. (*Lost in the Middle*, TACL 2024) and Chroma (*Context Rot*, 2025), opening sections establish precedence and live verification, closing sections replace long negative violation laundry lists with compact breach-flagging plus hard safety boundaries, and the handoff starter template stays strictly `<= 20` lines (`17` lines).

## 3. Rebuilt Skill Architecture (`15` Files, `67.4 KB` Total)

| Skill | Files | Lines (`SKILL.md`) | Scope Owned |
| --- | ---: | ---: | --- |
| `pc-dev-workspace` | 3 | 44 | Precedence chain, live verification, hard safety boundaries, LocalPC batching, quality/visual/UI audit standards, two-fail baseline bisect, host reserve + temporary offload/retry, Windows shell hygiene |
| `t3-code-agent` | 3 | 44 | T3 MCP orchestration, `.agents/models.json` deterministic routing (all providers enabled, explicit `modelSelection`), full-access column-zero `/goal `, Steer-vs-Spawn, cohesive worktrees, prompt merges on zero P0/P1, proactive rotation (`freshSession != itemCount`), opt-in autonomous supervisors |
| `project-drive-sync` | 2 | 42 | Seven-part raw `.md` Drive layout, single-flight non-destructive `rclone`, protected `docs/decisions/` and `docs/releases/` excludes, dated `results/` versioning, `_COMPLETE.json` receipts |
| `supervisor-workflows` | 6 | 27 | Lean plain-English router to 5 consolidated playbooks (`audit-and-cleanup`, `visual-and-ui-audit`, `research-and-planning`, `fleet-and-threads`, `autonomous-supervision`) |
| `web-session-handoff` | 1 | 55 | Zero-drift `17`-line `@LocalPC @T3 Code` pointer-only handoff template and verified cold-start takeover protocol |

## 4. Verification Summary

- **File reduction:** `32` files -> `15` clean skill files (`67.4 KB` total) plus lean `README.md` and `INSTRUCTIONS-FOR-GEMINI.md`.
- **Automated hygiene scan:** `0` version strings, `0` positional prompt IDs, `0` error-code soup, `0` magic-number threshold walls, `0` workflow negations, `0` pink-elephant/provider/project/personal leaks, `0` CRLF, `5/5` valid YAML frontmatter.
- **Repo boundary preserved:** `agent-overwatch` `main` remains untouched (`0` dirty, zero merge/push/tag); `feat/v1.5.0` remains parked locally with `P52` recorded verbatim in `operator-words.md`.
