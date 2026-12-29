# Roadmap: Agent Overwatch

## Milestones

- **v1.6.2 Track 13 + Track 14 Autonomous & De-Goodharted GSD Companion** - Phase 1 (active)

## Phases

- [x] **Phase 1: Track 13 + Track 14 Autonomous & De-Goodharted GSD Companion** - Close `CE-52`..`CE-69` (`P58`-`P65`): autonomous self-improvement, lean Web-session handoff + structured Drive context dump (`P61`), strict runtime-only Drive `_AI/` boundary (`P60`), host-repo `.planning/` + `AGENTS.md` dogfooding (`P59`/`P63`), Track 14 anti-Goodharted `25`-check byte/line/single-line caps (`CE-62`), `3` silent `@opengsd/gsd-core` schema & runtime global skill-dir fixes (`CE-63`), 4-part Delusional Prompting + 10x product software performance & codebase reduction without losing features (`CE-64`, `CE-67`), execution-host headroom-aware parallel fan-out (`CE-67`, `P64`), Anthropic gerund naming & plain-English prompt slugs (`CE-65`), Blind Test Project + independent raw transcript grading (`CE-66`), live blind-eval defect closures (`CE-68`), and Web fresh-chat Turn-2 MCP activation (`T14-07` / `CE-69` / `P65`) prior to `v1.6.2` release parity.

## Phase Details

### Phase 1: Track 13 + Track 14 Autonomous & De-Goodharted GSD Companion
**Goal**: Deliver autonomous human-like `@opengsd/gsd-core` self-improvement (`CE-52`..`CE-56`), clean runtime-only Drive `_AI/` hygiene (`CE-57`..`CE-58`, `P60`), proactive intent-driven Web skills with lean prompts (`CE-59`), native host-repo `.planning/` + `AGENTS.md` dogfooding with host-only `docs/reference/` Matrix & Drive sync mandate (`CE-60`, `P63`), lean Web-session handoff + structured Drive context dump (`CE-61`, `P61`), `25`-check de-Goodharted byte/line/single-line companion auditor (`CE-62`), verified safe `@opengsd/gsd-core` schema & multi-dir global skill resolution (`CE-63`), 4-part Delusional Prompting + 10x software perf & feature-preserving codebase reduction (`CE-64`, `CE-67`), execution-host headroom-aware parallel fan-out (`CE-67`, `P64`), Anthropic gerund naming & plain-English rules (`CE-65`), Blind Test Project raw transcript grading (`CE-66`, `CE-68`), Web fresh-chat Turn-2 MCP activation (`CE-69`, `P65`), and `v1.6.2` release verification.
**Depends on**: Nothing (initial host-repo native GSD milestone building on `v1.6.1`)
**Requirements**: T13-01, T13-02, T13-03, T13-04, T13-05, T13-06, T13-07, T13-08, T13-09, T13-10, T14-01, T14-02, T14-03, T14-04, T14-05, T14-06, T14-07
**Success Criteria** (what must be TRUE):
  1. Starter `templates/planning-config.json` and host `.planning/config.json` ship safe autonomous defaults (`mode: "yolo"`, `auto_advance: true`, `human_verify_mode: "end-of-phase"`, `tdd_mode: false`, `context_guard_mode: "warn"`, `deep_verify_all_phases: false`, gerund `agent_skills` wired to `gsd-planner` and `gsd-verifier`, zero dead `agent_tools` `mcp__*`), install gerund local skills across `~/.gemini/config/skills/`, `~/.config/opencode/skills/`, and `~/.agents/skills/` (`gsd-tools.cjs query agent-skills` `0` warnings), route `stale` to `/gsd-execute-phase <N> --no-transition`, and partition `human_needed` autonomously.
  2. Unattended Tier-2 workflows use `/gsd-quick --validate` (or `--research --validate`) and `/gsd-quick-batch --validate`, reserving `--discuss` and `--full` strictly for human-present interactive sessions.
  3. Gerund local skills (`local-skills/{orchestrating-gsd,verifying-live-ui,improving-autonomously}/`) and Web skills (`skills/{supervising-cockpit,auditing-visual-ui,syncing-drive-research}/`) drive non-interactive `/gsd-phase` self-creation, automated test authoring, 4-part Delusional Prompting + 10x product software performance/efficiency & codebase reduction without losing features backed by empirical benchmarks + full tests, execution-host headroom-aware parallel fan-out across file-disjoint workstreams & concurrent test shards (`T14-06`), 2-Tier Split Scoreboard, Fix-Before-Re-Run, and Standing Execution Continuity.
  4. Live Google Drive `_AI/` schema holds only `Skills/`, `Prompts/`, `Templates/`, `Local-Skills/`, and `gdrive-project-schema.md` while `_archive/`, positive `docs/authoring-guide.md`, maintainer `README.md`, and dev/research/operator-words live strictly in `Projects/agent-overwatch/`; deprecated `critic`/`visual-critic` tokens and `200+` invented jargon hits are scrubbed, and Web skills are proactive and intent-driven.
  5. Progressive-disclosure `supervising-cockpit/references/session-handoff.md`, ultra-lean `<= 1,800`-char `prompts/web/handoff-dump.md`, and `handoffs/<YYYY-MM-DD-session-NN>/` Drive schema deliver secret-scrubbed 5-file context dumps (`_COMPLETE.json` strictly last) returning only a `<= 20`-line Fresh-Chat Pointer (`T13-10`).
  6. De-Goodharted `25`-check `build-and-check.mjs` replaces cross-file keyword-stuffing regexes with real byte/line/single-line caps (`SKILL.md <= 4,500 B`, single line `<= 300` chars, Web prompts `<= 1,800` chars, T3 goals `<= 2,400` chars, `10` individual `references/goals/*.md`, zero repeated `Co-Authored-By:` Pink Elephants) (`T14-01`).
  7. Host repository `agent-overwatch` passes `node gsd-companion/scripts/build-and-check.mjs` (`25/25 = 0, PASS`), `gsd-tools query state.validate --strict` (`valid: true`, `scope: "complete"`), `generate-claude-md --auto --output AGENTS.md` (`sections_skipped: []`), `npm run audit:docs`, `npm test`, `npm run pack:check`, `node scripts/verify-release.mjs --tag v1.6.2 --allow-untagged`, live **Blind Test Project + independent raw transcript grader** runs (`T14-05`, `CE-66`, `CE-68`), and zero active Turn-1 MCP contradictions (`T14-07`, `CE-69`, `P65`).
**Plans**: 0 plans (execution tracked across Track 13 + Track 14 Waves 1-4B)

## Progress

| Phase | Plans Complete | Status | Completed |
| --- | --- | --- | --- |
| 1. Track 13 + Track 14 Autonomous & De-Goodharted GSD Companion | 0/0 | Complete (Waves 1-4B complete: `CE-68` verified across 3 live blind T3 runs, `CE-69` Turn-2 MCP activation aligned across all active planes & all gates green) | 2026-12-29 |
