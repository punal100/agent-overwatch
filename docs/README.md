# Agent Overwatch Documentation

Documentation follows the four-quadrant layout: **tutorials** walk through setup step-by-step, **how-to guides** solve operational tasks, **reference** specifies exact CLI flags and schemas, and **explanation** covers the context-engineering architecture.

## GSD Companion Kit (`v1.6.3`)

- [GSD Companion Kit (`gsd-companion/README.md`)](../gsd-companion/README.md) - Ultra-lean, project-agnostic companion kit for global `@opengsd/gsd-core` across parallel OpenCode and Antigravity sessions inside T3 Code (strict GSD-native `generate-claude-md --auto` `templates/AGENTS.md` `<= 4,096 B` with untouched `<!-- GSD:* -->` markers, generic starter `templates/{checklist.md,models.json,planning-config.json}` with `<= 16 KB` per-shard permanent standing nitpicks `checklist.md` + safe autonomous defaults `mode: "yolo"`/`auto_advance`/`tdd_mode: false`/`context_guard_mode: "warn"`/`agent_skills` + 4 drop-in `templates/testing-and-verification/` project docs + opt-in `templates/profiles/`, 3 gerund proactive Web skills `skills/{supervising-cockpit,auditing-visual-ui,syncing-drive-research}/` with 1-hop `references/` incl. on-demand session handoff dump, 3 gerund local skills under plural `local-skills/{orchestrating-gsd,verifying-live-ui,improving-autonomously}/` with `10` individual `references/goals/*.md` files, `34` lean plain-English two-surface prompts [`24` Web `<= 1,800` chars / `10` T3 `<= 2,400` chars], headroom-aware parallel fan-out & 10x product software performance + codebase reduction, Clean Commit-Message Hygiene, runtime-only Drive `_AI/` & `handoffs/` schema, and `25`-check de-Goodharted deterministic compiler/auditor).
- [GSD Companion Authoring & Operating Guide (`gsd-companion/docs/authoring-guide.md`)](../gsd-companion/docs/authoring-guide.md) - Repo-local positive-framed engineering and prompt-design standard for global `@opengsd/gsd-core`, real byte/line/single-line anti-Goodharting caps, gerund skill naming, 4-part Delusional Prompting + external proof, T3 thread lifecycle, and runtime-only Drive sync (stored strictly in `Projects/agent-overwatch/` and excluded from live Drive `_AI/` per `CE-57`/`CE-65`/`P60`).

## Evergreen Research Library

- [Evergreen Research Library (`docs/research/README.md`)](research/README.md) - Permanent, never-archived collection of empirical context-engineering studies, forensic supervision audits, prompt-engineering references, and architectural decisions (including the [`@opengsd/gsd-core` adoption & archive note](research/2026-12-26-gsd-core-adoption-and-overwatch-archive.md)).
- [Blind Black-Box QA Telemetry, Layering Inversion & Anti-Impossible Hard-Brakes (`docs/research/2026-12-30-blind-qa-telemetry-and-anti-impossible-hard-brakes.md`)](research/2026-12-30-blind-qa-telemetry-and-anti-impossible-hard-brakes.md) - Track 15 (`CE-70`..`CE-74`, `P66`-`P67`, `[A47]`-`[A57]`) anonymized 18-hour cross-project forensic audit (`707` threads, `1,655` runs, `301.07h`, `2.69B` tokens) codifying the 4-Layer Verification Pyramid (Blind Persona strictly Layer 4), Path A vs Path B (`/gsd-ui-phase`) separation, fail-closed observer/scorecard/real-fixture telemetry, first-class `INFEASIBLE` + `K=2` no-progress circuit breakers + Outcome-Over-Utilization, Question-Verdict Ledger & Binary-Before-Delta reporting, and unattended window closeout hygiene.
- [Live Blind T3 Code Eval & Raw Transcript Audit (`docs/research/2026-12-29-blind-t3-eval-transcript-audit.md`)](research/2026-12-29-blind-t3-eval-transcript-audit.md) - Live behavioral validation across `3` blind T3 runs (`scripts/blind-eval-t3.mjs`, `6/6` tests, `45/45` global runtime skill parity + live `agent-skills` `2/2` `0` warnings) surfacing and closing `CE-68` (`GSD_WORKSTREAM=main` `8 -> 0`, `goal_report` `3 -> 0..1`, GSD `.md` reads `14 -> 7 -> 3` & `.cjs` `6 -> 0`, live product bug fixes `0/2 -> 2/2`, `3/8 -> 5/8`).
- [Delusional Prompting, Anti-Goodharting Skill Design & Blind Transcript Evals (`docs/research/2026-12-29-delusional-prompting-and-blind-skill-evals.md`)](research/2026-12-29-delusional-prompting-and-blind-skill-evals.md) - Track 14 (`CE-62`..`CE-68`, `P62`-`P64`) empirical brief reversing the Dec 26 misread of `"delusional"` (`O-P31a`), documenting Lauren Tan & Addy Osmani's 4-part Delusional Prompting stretch lever (10x product software performance & codebase reduction without losing features, distinct from execution-host parallel fan-out) paired with SCoRe / Stanford Bayesian spiral external-oracle guardrails, Anthropic Agent Skills gerund (`-ing`) naming & anti-Goodharting (`IFScale`, Context7 `/anthropics/skills/skill-creator`), runtime global skill-dir parity, and the **Blind Test Project + independent raw transcript grader** protocol (`grader.md` / `comparator.md`).
- [9+ Hour Unattended GSD Supervision Post-Mortem Audit -- Deep Audit v10 (`docs/research/2026-12-28-9h-unattended-gsd-postmortem-audit.md`)](research/2026-12-28-9h-unattended-gsd-postmortem-audit.md) - **Deep Audit v10** item-by-item forensic audit converging `356` cumulative cross-project follow-up commits (`92` + `264`), `137` overnight T3 threads (`189,735` DB events), `43` follow-up live T3 threads (`113` runs, `174` prompts), `3` live blind T3 eval runs, `@opengsd/gsd-core` `v1.26.0` upstream source audits (incl. `10` usage-doc discrepancies, two-stage `human_needed`, `--discuss`, and `3` silent schema/skill-dir bugs), live Drive `[Drive runtime root]` confusion audit, lean Web-session handoff + Drive context-dump architecture (`P61`/`CE-61`), brutal prompt-engineering hunch audit + web/Context7 audit + parallel host fan-out vs. 10x software perf/codebase reduction + live blind-eval fixes (`CE-62`-`CE-68`, `P62`-`P64`), anonymized `AGENTS.md` bloat autopsy, git commit-message leak audit (`P55`), and host-repo GSD-init compatibility audit (`P59`) surfacing `CE-01`-`CE-68`, `P01`-`P64` + `GP-01` + `35` recovered `feat/v1.5.0` directives, and prioritized `15`-track (`Track 0`-`Track 14`) remediation blueprint paired with [`cause-effect-and-operator-words-matrix.md`](reference/cause-effect-and-operator-words-matrix.md) (`69` rows `CE-01`..`CE-69`) and [`operator-words-compliance-ledger.md`](reference/operator-words-compliance-ledger.md) (`101` ledger entries).
- [GSD-Core Prompting, Verification & Agent Contracts Guideline (`docs/research/2026-12-27-gsd-core-prompting-verification-and-agent-contracts.md`)](research/2026-12-27-gsd-core-prompting-verification-and-agent-contracts.md) - Distilled `@opengsd/gsd-core` engineering reference covering research hierarchy + `ctx7` CLI fallback, Comment-Text Discipline, untrusted-input defense, context-budget scaling & Pre-Phase MCP Audit, 4-level/honest/convergence verification, Nyquist compliance, failure surfacing, formal agent contracts, bounded revision loops, and fail-closed dispatch isolation.
- [Operator Goal Prompts -- Sanitized Reference Archive (`docs/research/2026-12-27-operator-goal-prompts-sanitized-archive.md`)](research/2026-12-27-operator-goal-prompts-sanitized-archive.md) - Full verbatim sanitized historical archive of operator goal prompts (`V1`-`V5`, thin-coordinator non-GSD goals, side-quest POCs, Ask-First, dirty-tree reconciliation, multi-session isolation, and patch-ready Plan-Only scheduling).

## Releases

- [Agent Overwatch v1.6.3 Release Notes](releases/v1.6.3.md)
- [Agent Overwatch v1.6.2 Release Notes](releases/v1.6.2.md)
- [Agent Overwatch v1.6.1 Release Notes](releases/v1.6.1.md)
- [Agent Overwatch v1.6.0 Release Notes](releases/v1.6.0.md)
- [Agent Overwatch v1.5.3 Release Notes](releases/v1.5.3.md)
- [Agent Overwatch v1.5.2 Release Notes](releases/v1.5.2.md)
- [Agent Overwatch v1.5.1 Release Notes](releases/v1.5.1.md)
- [Agent Overwatch v1.5.0 Release Notes](releases/v1.5.0.md)
- [Agent Overwatch v1.4.0 Release Notes](releases/v1.4.0.md)
- [Agent Overwatch v1.3.11 Release Notes](releases/v1.3.11.md)
- [Agent Overwatch v1.3.10 Release Notes](releases/v1.3.10.md)
- [Agent Overwatch v1.3.9 Release Notes](releases/v1.3.9.md)
- [Agent Overwatch v1.3.8 Release Notes](releases/v1.3.8.md)
- [Agent Overwatch v1.3.7 Release Notes](releases/v1.3.7.md)
- [Agent Overwatch v1.3.6 Release Notes](releases/v1.3.6.md)
- [Agent Overwatch v1.3.5 Release Notes](releases/v1.3.5.md)
- [Agent Overwatch v1.3.4 Release Notes](releases/v1.3.4.md)
- [Agent Overwatch v1.3.3 Release Notes](releases/v1.3.3.md)
- [Agent Overwatch v1.3.2 Release Notes](releases/v1.3.2.md)
- [Agent Overwatch v1.3.1 Release Notes](releases/v1.3.1.md)
- [Agent Overwatch v1.3.0 Release Notes](releases/v1.3.0.md)
- [Agent Overwatch v1.2.0 Release Notes](releases/v1.2.0.md)
- [Agent Overwatch v1.1.8 Release Notes](releases/v1.1.8.md)
- [Agent Overwatch v1.1.7 Release Notes](releases/v1.1.7.md)
- [Agent Overwatch v1.1.6 Release Notes](releases/v1.1.6.md)
- [Agent Overwatch v1.1.5 Release Notes](releases/v1.1.5.md)
- [Agent Overwatch v1.1.4 Release Notes](releases/v1.1.4.md)
- [Agent Overwatch v1.1.3 Release Notes](releases/v1.1.3.md)
- [Agent Overwatch v1.1.2 Release Notes](releases/v1.1.2.md)
- [Agent Overwatch v1.1.1 Release Notes](releases/v1.1.1.md)
- [Agent Overwatch v1.1.0 Release Notes](releases/v1.1.0.md)
- [Agent Overwatch v1.0.1 Release Notes](releases/v1.0.1.md)
- [Agent Overwatch v1.0.0 Release Notes](releases/v1.0.0.md)
- [Changelog (`CHANGELOG.md`)](../CHANGELOG.md)

## Tutorials

- [Quickstart - Onboard a New or Existing Repository](tutorials/quickstart.md)

## Example Sets

- [Choose Your Cockpit (T3 recommended, single non-T3, combined non-T3)](../examples/README.md)

## How-To Guides

- [Unified T3-First MCP & Canonical Skill-Root Setup](how-to/unified-t3-mcp-and-skills.md)
- [Operator Prompting Guide (Formula, Scorecard, and Library)](how-to/operator-prompting-guide.md)
- [Use Lean Web AI Supervisor Prompts (20-Prompt @skill Catalog + Fallback Cards)](how-to/web-supervisor-prompts.md)
- [Schedule Generic Web Supervision Wakeups](how-to/web-supervision-schedule.md)
- [Set Up the Always-ON Single T3-Side Supervisor and Mechanical Self-Rotation](how-to/t3-self-rotation-and-cron.md)
- [Drop-In Auto-Upgrade Prompts (Projects & Web AI Orchestrators)](how-to/upgrade-prompts.md)
- [Supervise Local Coding Harnesses from a Web AI](how-to/supervise-from-web-ai.md)
- [Rotate Sessions Safely Without Losing Context or Violating ToS](how-to/rotate-sessions-safely.md)
- [Run an Opt-In Swarm](how-to/run-an-opt-in-swarm.md)

## Reference

- [Maintainer Coding Standard & Version-Update Checklist](reference/maintainer-coding-standard.md)
- [Cause-and-Effect, Research & Operator-Words Reference Matrix (`CE-01`..`CE-74`)](reference/cause-effect-and-operator-words-matrix.md)
- [Operator-Words Compliance Ledger (`P01`-`P67`, `GP-01` & Recovered `O-P31`-`O-P53`)](reference/operator-words-compliance-ledger.md)
- [CLI Tools & Exit Codes Index (`scripts/agent/*.mjs` & `agent-overwatch`)](reference/cli-tools.md)
  - [Installer, Lifecycle & Shared Modules](reference/cli/installer-and-lifecycle.md)
  - [Overwatch CLI, Models & Repo Helpers](reference/cli/overwatch-and-models.md)
  - [T3 Cockpit & Swarm Planner](reference/cli/t3-and-swarm.md)
  - [Drive Sync, Privacy & Verification Helpers](reference/cli/drive-sync-and-privacy.md)
  - [Legacy Non-T3 Tools (Banned Inside T3 Code)](reference/cli/legacy-tools.md)
- [Repository Configuration (`.agent-harness.json`)](reference/configuration.md)

## Explanation

- [Why Dedicated Supervisor Threads and Mechanical Rotation Exist](explanation/why-dedicated-cron-and-rotation.md)
- [Multi-Stage Adversarial Audits, Formal Invariants, Performance & Diataxis](explanation/multi-stage-audit-and-invariants.md)
- [Context Engineering, Thin Coordinators & Why Pre-Compaction Rotation Beats `/compact`](explanation/context-engineering.md)
- [Context Architecture, Skills & Deterministic Tooling](explanation/context-architecture-and-skills.md)
- [Failure & Drift Recovery Taxonomy](explanation/recovery-taxonomy.md)
- [Multi-Project Compute Policy & Anti-Substitution Fidelity Gate](explanation/multi-project-compute-policy.md)
- [Opt-In Swarm Overlay: Demand, Pressure & ToS Separation](explanation/swarm-overlay.md)
