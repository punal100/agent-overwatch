# Requirements: Agent Overwatch Tracks 13 & 14

**Defined:** 2026-12-29
**Core Value:** Autonomous, low-ceremony, de-Goodharted, hardware-agnostic `@opengsd/gsd-core` companion workflows, clean Drive `_AI/` runtime surfaces, lean handoff context dumps, native host-repo GSD governance, and behavioral blind transcript verification.

## Track 13 Requirements (`CE-52`..`CE-61`)

### Autonomous GSD Self-Improvement (`CE-52`..`CE-56`)

- [x] **T13-01** (`CE-52`): Resolve the two-stage `gsd-verifier` `human_needed` halt trap via `agent_skills` injection, wired behavioral/E2E proofs, and autonomous automatable-vs-`EXTERNAL` partitioning with `/gsd-execute-phase <N> --no-transition` re-verification (config defaults refined in `T14-02`).
- [x] **T13-02** (`CE-53`): Ship autonomous defaults in `gsd-companion/templates/planning-config.json` (`mode: "yolo"`, `auto_advance: true`, `human_verify_mode: "end-of-phase"`, `agent_skills`; broken `tdd_mode: true`/`context_guard_mode: "auto"`/`agent_tools` repaired in `T14-02`) and route `stale` to `/gsd-execute-phase <N> --no-transition`.
- [x] **T13-03** (`CE-54`): Route unattended Tier-2 execution through `/gsd-quick --validate` (or `--research --validate`) and `/gsd-quick-batch --validate` while reserving `--discuss`/`--full` strictly for human-present interactive sessions.
- [x] **T13-04** (`CE-55`): Ship the 3rd non-`gsd-` local skill (renaming to `improving-autonomously` in `T14-04`), self-improvement prompts, and non-interactive `/gsd-phase` self-creation + automated test authoring.
- [x] **T13-05** (`CE-56`): Enforce the 2-Tier Split Scoreboard (`Automatable Software: X/Y [x]` vs `EXTERNAL / Operator Sign-Off: Z`), Fix-Before-Re-Run (patch diagnosed root causes before repeating full E2E sweeps), and Standing Execution Continuity.

### Drive Runtime Hygiene & Proactive Web Skills (`CE-57`..`CE-59`, `P60`)

- [x] **T13-06** (`CE-57`): Restrict live Google Drive `_AI/` strictly to runtime folders (`Skills/`, `Prompts/`, `Templates/`, `Local-Skills/`, `gdrive-project-schema.md`), storing all `_archive/`, authoring playbook, maintainer `README.md`, and dev/research/operator-words exclusively in `Projects/agent-overwatch/`, and scrub deprecated `critic`/`visual-critic` tokens across `gsd-companion/` in favor of `/gsd-ui-review` and `/gsd-code-review`.
- [x] **T13-07** (`CE-58`): Align Drive local-skill folder casing, `_archive/` search exclusion, `@LocalPC` handoff wording, and 1:1 T3 slug parity.
- [x] **T13-08** (`CE-59`): Make Web skills and Saved Info proactive and intent-driven, and strip internal GSD warning/step codes and duplicated skill boilerplate from prompts.

### Host-Repo Dogfooding, Lean Handoff Dump & Release Parity (`CE-60`..`CE-61`, `P61`)

- [x] **T13-09** (`CE-60`): Initialize native `@opengsd/gsd-core` `.planning/` inside `agent-overwatch`, exclude `.planning/` from npm pack, mark `.planning/` brand-exempt in `tests/release.test.mjs`, and generate verbatim `AGENTS.md` via `generate-claude-md --auto --output AGENTS.md` (`sections_skipped: []`) pointing cleanly at repo-relative `docs/reference/` (updated in Wave 1 per `P63` to mandate updating `docs/reference/` Matrix + final Drive sync).
- [x] **T13-10** (`CE-61`): Deliver progressive-disclosure lean Web-session handoff + structured 5-file Drive context dump (renaming in `T14-04` to `supervising-cockpit/references/session-handoff.md`), ultra-lean `<= 1,800`-char `prompts/web/handoff-dump.md`, and `Projects/<project>/handoffs/<YYYY-MM-DD-session-NN>/` schema (`_COMPLETE.json` strictly last).

## Track 14 Requirements (`CE-62`..`CE-69`, `P62`-`P65`)

- [x] **T14-01** (`CE-62`): Replace cross-file keyword-stuffing regexes in `build-and-check.mjs` with `25` high-signal de-Goodharted checks enforcing real byte/line/single-line caps (`SKILL.md <= 4,500 B`, single line `<= 300` chars, Web prompts `<= 1,800` chars, T3 goals `<= 2,400` chars, `10` individual `references/goals/*.md`, single-owner positive rules, zero repeated `Co-Authored-By:` Pink Elephants).
- [x] **T14-02** (`CE-63`): Fix all `3` silent `@opengsd/gsd-core` schema bugs in both `.planning/config.json` and `gsd-companion/templates/planning-config.json` (`tdd_mode: false`, `context_guard_mode: "warn"`, `deep_verify_all_phases: false`, zero dead `agent_tools` `mcp__*`, gerund `agent_skills`), and document/verify multi-dir global installation (`~/.gemini/config/skills/`, `~/.config/opencode/skills/`, `~/.agents/skills/`).
- [x] **T14-03** (`CE-64`): Reverse the `2026-12-26` misread of `"delusional"` via evergreen `docs/research/2026-12-29-delusional-prompting-and-blind-skill-evals.md` and embed the 4-part Delusional Prompting frame (Tame Ceiling -> 10x Stretch Lever -> Hard Invariants -> External Objective Proof Bar) paired with external deterministic oracles inside `local-skills/improving-autonomously/`.
- [x] **T14-04** (`CE-65`): Adopt Anthropic gerund naming (`skills/{supervising-cockpit,auditing-visual-ui,syncing-drive-research}/`, plural `local-skills/{orchestrating-gsd,verifying-live-ui,improving-autonomously}/`, Drive `Local-Skills/`), plain-English prompt slugs, positive `docs/authoring-guide.md`, scrub `200+` invented jargon hits, and update host `AGENTS.md` per `P63`.
- [x] **T14-05** (`CE-66`, `CE-68`): Ship reusable `scripts/blind-eval-t3.mjs` + `tests/v162-blind-eval.test.mjs` (`6/6`), execute live **Blind Test Project + independent raw transcript grader** runs (`3` live runs in `docs/research/2026-12-29-blind-t3-eval-transcript-audit.md`), and close all `3` real live P0/P1 behavioral defects (`CE-68`: flat-mode `GSD_WORKSTREAM`/`--ws`, single-tier black-box `gsd-tools.cjs`, conditional `goal_report`).
- [x] **T14-06** (`CE-67`, `P64`): Enforce execution-host headroom measurement and parallel fan-out across file-disjoint workstreams & concurrent test shards within `sessionCaps` (`supervising-cockpit`, `orchestrating-gsd`, `remote-compute-fleet`), and explicitly distinguish product software performance choking/bottlenecks inside `improving-autonomously` Delusional Prompting targeting measured 10x runtime efficiency AND codebase reduction without losing features, verified by empirical before/after benchmarks + full tests.
- [x] **T14-07** (`CE-69`, `P65`): Standardize and mechanically enforce Web fresh-chat Turn-2 MCP activation across `gsd-companion/` (skills, prompts, Saved Info, compiled sheets, authoring guide, `build-and-check.mjs`), active `docs/`, `harness/`, `examples/`, and `orchestrator/` (updating all `48+` legacy `Always allow Turn 1` references to `Turn 2`).

## Traceability

| Requirement | CE Mapping | Phase | Status |
| --- | --- | --- | --- |
| T13-01 | CE-52 | Phase 1 | Complete |
| T13-02 | CE-53 | Phase 1 | Complete |
| T13-03 | CE-54 | Phase 1 | Complete |
| T13-04 | CE-55 | Phase 1 | Complete |
| T13-05 | CE-56 | Phase 1 | Complete |
| T13-06 | CE-57 | Phase 1 | Complete |
| T13-07 | CE-58 | Phase 1 | Complete |
| T13-08 | CE-59 | Phase 1 | Complete |
| T13-09 | CE-60 | Phase 1 | Complete |
| T13-10 | CE-61 | Phase 1 | Complete |
| T14-01 | CE-62 | Phase 1 | Complete |
| T14-02 | CE-63 | Phase 1 | Complete (`45/45` global skills + `0` warnings) |
| T14-03 | CE-64 | Phase 1 | Complete |
| T14-04 | CE-65 | Phase 1 | Complete |
| T14-05 | CE-66, CE-68 | Phase 1 | Complete (3 live blind T3 runs + CE-68 verified) |
| T14-06 | CE-67 | Phase 1 | Complete |
| T14-07 | CE-69 | Phase 1 | Complete (host repo, kit, legacy planes & Drive synced) |

**Coverage:**
- Track 13 + Track 14 requirements: 17 total (`10` Track 13 + `7` Track 14)
- Mapped to phases: 17
- Unmapped: 0
