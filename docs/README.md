# Agent Overwatch Documentation

Documentation follows the four-quadrant layout: **tutorials** walk through setup step-by-step, **how-to guides** solve operational tasks, **reference** specifies exact CLI flags and schemas, and **explanation** covers the context-engineering architecture.

## GSD Companion Kit (`v1.6.1`)

- [GSD Companion Kit (`gsd-companion/README.md`)](../gsd-companion/README.md) - Ultra-lean, project-agnostic companion kit for global `@opengsd/gsd-core` across parallel OpenCode and Antigravity sessions inside T3 Code (strict GSD-native `generate-claude-md --auto` `templates/AGENTS.md` `<= 4,096 B` with `<= 10` crisp handwritten bullets outside untouched `<!-- GSD:* -->` markers, generic starter `templates/{checklist.md,models.json,planning-config.json}` with `<= 16 KB` per-shard permanent standing nitpicks `checklist.md` + `ai_integration_phase`/`windows_enforce`/`compact_content`/`hooks.*` + 4 drop-in `templates/testing-and-verification/` project docs + opt-in `templates/profiles/`, 3 standalone `skills/` with 1-hop `references/`, 2 non-`gsd-` local skills [`local-skill/local-orchestrator/` with 8 co-located `/goal` templates + `local-skill/e2e-human-verifier/` with 10-method micro-UX Binary Oracles], 31 two-surface short-ID prompts [22 Web / 9 T3], Clean Commit-Message Hygiene, Drive project schema, and 45-check deterministic compiler/auditor).
- [What to Do and What Not to Do Playbook (`gsd-companion/DO-AND-DONT.md`)](../gsd-companion/DO-AND-DONT.md) - Positive-framed engineering and prompt-design reference for global `@opengsd/gsd-core`, link-mode `AGENTS.md`, per-surface research, T3 thread lifecycle, evergreen `docs/research/`, `EXTERNAL` verification, `gsd-tools.cjs` quirks, and single-flight Drive sync.

## Evergreen Research Library

- [Evergreen Research Library (`docs/research/README.md`)](research/README.md) - Permanent, never-archived collection of empirical context-engineering studies, forensic supervision audits, prompt-engineering references, and architectural decisions (including the [`@opengsd/gsd-core` adoption & archive note](research/2026-12-26-gsd-core-adoption-and-overwatch-archive.md)).
- [9+ Hour Unattended GSD Supervision Post-Mortem Audit -- Deep Audit v8 (`docs/research/2026-12-28-9h-unattended-gsd-postmortem-audit.md`)](research/2026-12-28-9h-unattended-gsd-postmortem-audit.md) - **Deep Audit v8** item-by-item forensic audit converging `356` cumulative cross-project follow-up commits (`92` + `264`), `137` overnight T3 threads (`189,735` DB events), `@opengsd/gsd-core` `v1.26.0` upstream source audit, Drive parity checks, an anonymized `AGENTS.md` bloat autopsy, a git commit-message privacy/metadata leak audit (`P55`), and a complete `@opengsd/gsd-core` `v1.26.0` official usage-doc & source-code compliance audit (`10` verified discrepancies) surfacing `6` breakthroughs, `7` second-order verification illusions, second-wave systemic failure modes (`CE-27`-`CE-35`), `10` overnight post-release bypasses (`CE-36`-`CE-45`), and `6` native-usage, `AGENTS.md`, & commit-message hygiene failure modes (`CE-46`-`CE-51`: `AGENTS.md` jargon/bloat/repetition/broken `@`-links & marker corruption, `planning-config.json` `W016`/`claude_md_path`/`use_worktrees`/Chrome-CLI misconfigurations, reserved `gsd-*` local skill prefix collision & non-canonical `.planning/` root / gitignored `.planning/ui-reviews/` paths, inaccurate command flows/CLI flags/Antigravity paths/Node `>= 24.0.0` prerequisite, missed native `WINDOWS.md`/`agent_skills`/`context`/`--role`/MCP features, and Clean Commit-Message Hygiene `CE-51`), Root Cause #0 (`52` active phases + `11` verified "chasing the impossible" failures), Gemini Saved Info, Web skills/prompts/MCP, local `/goal` templates, `AGENTS.md`, `P02` parroting, `P01`-`P57` + `35` recovered `feat/v1.5.0` directives, and prioritized 13-track (`Track 0`-`Track 12`, `45` deterministic checks) remediation blueprint paired with [`cause-effect-and-operator-words-matrix.md`](reference/cause-effect-and-operator-words-matrix.md) (`51` rows `CE-01`..`CE-51`) and [`operator-words-compliance-ledger.md`](reference/operator-words-compliance-ledger.md) (`93` ledger entries).
- [GSD-Core Prompting, Verification & Agent Contracts Guideline (`docs/research/2026-12-27-gsd-core-prompting-verification-and-agent-contracts.md`)](research/2026-12-27-gsd-core-prompting-verification-and-agent-contracts.md) - Distilled `@opengsd/gsd-core` engineering reference covering research hierarchy + `ctx7` CLI fallback, Comment-Text Discipline, untrusted-input defense, context-budget scaling & Pre-Phase MCP Audit, 4-level/honest/convergence verification, Nyquist compliance, failure surfacing, formal agent contracts, bounded revision loops, and fail-closed dispatch isolation.
- [Operator Goal Prompts -- Sanitized Reference Archive (`docs/research/2026-12-27-operator-goal-prompts-sanitized-archive.md`)](research/2026-12-27-operator-goal-prompts-sanitized-archive.md) - Full verbatim sanitized historical archive of operator goal prompts (`V1`-`V5`, thin-coordinator non-GSD goals, side-quest POCs, Ask-First, dirty-tree reconciliation, multi-session isolation, and patch-ready Plan-Only scheduling).

## Releases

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
- [Cause-and-Effect, Research & Operator-Words Reference Matrix (`CE-01`..`CE-51`)](reference/cause-effect-and-operator-words-matrix.md)
- [Operator-Words Compliance Ledger (`P01`-`P57`, `GP-01` & Recovered `O-P31`-`O-P53`)](reference/operator-words-compliance-ledger.md)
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
