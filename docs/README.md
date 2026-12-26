# Agent Overwatch Documentation

Documentation follows the four-quadrant layout: **tutorials** walk through setup step-by-step, **how-to guides** solve operational tasks, **reference** specifies exact CLI flags and schemas, and **explanation** covers the context-engineering architecture.

## GSD Companion Kit (`v1.5.0`)

- [GSD Companion Kit (`gsd-companion/README.md`)](../gsd-companion/README.md) - Ultra-lean Web-side companion kit for global `@opengsd/gsd-core` across OpenCode and Antigravity inside T3 Code (`templates/AGENTS.md`, 3 standalone Web skills, 16 two-surface short-ID prompts, Drive project schema, and deterministic compiler/auditor).

## Evergreen Research Library

- [Evergreen Research Library (`docs/research/README.md`)](research/README.md) - Permanent, never-archived collection of empirical context-engineering studies, forensic supervision audits, prompt-engineering references, and architectural decisions (including the [`@opengsd/gsd-core` adoption & archive note](research/2026-12-26-gsd-core-adoption-and-overwatch-archive.md)).

## Releases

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
