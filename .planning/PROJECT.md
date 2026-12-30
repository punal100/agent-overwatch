# Agent Overwatch

## What This Is

Agent Overwatch is a zero-dependency Node.js context-engineering, supervision, and verification toolkit organized into three clean domain planes: the canonical `@opengsd/gsd-core` companion kit under `gsd-companion/`, tool-agnostic Web supervisor workflows and skills under `orchestrator/`, and cross-platform PC coding harness CLI tools, adapters, skills, and templates under `harness/`.

## Core Value

Deliver lean, deterministic, hardware-agnostic, and privacy-clean engineering guardrails and companion skills so human operators and multi-session AI coding agents ship verified software with zero runtime dependencies and zero silent drift.

## Requirements

### Active

- Track 13 (`T13-01`..`T13-10`, `CE-52`..`CE-61`, `P58`-`P61`) + Track 14 (`T14-01`..`T14-07`, `CE-62`..`CE-69`, `P62`-`P65`) + Track 15 (`T15-01`..`T15-05`, `CE-70`..`CE-74`, `P66`-`P67`): Close the autonomous `@opengsd/gsd-core` self-improvement halt trap, unattended Tier-2 `--discuss` stall, missing phase/quick/fast/test self-creation, Drive `_AI/` runtime pollution (`P60`), lean Web-session handoff + Drive context dump (`P61`), host-repo `.planning/` dogfooding, Track 14 anti-Goodharted `25`-check byte/line/single-line caps, `3` silent schema/runtime global skill-dir fixes, 4-part Delusional Prompting + 10x product software performance & feature-preserving codebase reduction + execution-host headroom-aware parallel fan-out (`P64`), Anthropic gerund naming (`supervising-cockpit`, `auditing-visual-ui`, `syncing-drive-research`, `local-skills/{orchestrating-gsd,verifying-live-ui,improving-autonomously}`, `docs/authoring-guide.md`), Blind Test Project raw transcript evaluation (`scripts/blind-eval-t3.mjs`, `tests/v162-blind-eval.test.mjs`, `CE-68`), Web fresh-chat Turn-2 MCP activation (`CE-69`, `P65`), and Track 15 Blind QA Layer-4 pyramid, Path A vs Path B split, fail-closed observer/scorecard/real-fixture telemetry, first-class `INFEASIBLE` + `K=2` circuit breakers + Outcome-Over-Utilization, Question-Verdict Ledger & Binary-Before-Delta reporting, and unattended closeout hygiene (`CE-70`..`CE-74`, `P66`-`P67`).

### Validated

- Zero-dependency cross-platform CLI and release verifier (`deps=0`, Node `>= 20.0.0`, Windows/Linux/macOS parity).
- Canonical `gsd-companion/` single source of truth (`P56`), deterministic `25`-check compiler/auditor, Diataxis documentation structure, privacy-clean public repo hygiene, and verbatim operator-words sharding (`P01`-`P67`, `GP-01`, `O-P31`-`O-P53`).

### Out of Scope

- Third-party runtime npm dependencies (`package.json` `dependencies` stays empty).
- Machine-local secrets, workstation paths, private project names, or raw cloud folder IDs inside tracked files.

## Standing Constraints

- **Maintainer Standard:** Follow [`docs/reference/maintainer-coding-standard.md`](../docs/reference/maintainer-coding-standard.md) before every code, doc, prompt, or release change.
- **Canonical Companion Source:** Keep [`gsd-companion/`](../gsd-companion/README.md) as the sole canonical `@opengsd/gsd-core` companion kit source of truth inside `agent-overwatch`.
- **Verbatim Operator Words:** Record substantive operator directives verbatim (sanitized for public privacy) in [`docs/reference/requirements/operator-words*.md`](../docs/reference/requirements/operator-words.md) shards (`<= 14 KB` roll threshold; archive only on explicit operator command).
- **Evidence Matrices:** Keep [`docs/reference/cause-effect-and-operator-words-matrix.md`](../docs/reference/cause-effect-and-operator-words-matrix.md) (`CE-01`..`CE-74`, `74` rows) and [`docs/reference/operator-words-compliance-ledger.md`](../docs/reference/operator-words-compliance-ledger.md) (`103` entries) reconciled with every track.
- **Drive Runtime Boundary (`P60`, `P63`):** Keep live Google Drive `_AI/` strictly limited to `Skills/`, `Prompts/`, `Templates/`, `Local-Skills/`, and `gdrive-project-schema.md`; store all `_archive/`, authoring playbook, maintainer `README.md`, and dev/research/operator-words strictly in `Projects/agent-overwatch/`.
- **Verification Gate:** Pass all 5 mandatory pre-commit verification commands (`node gsd-companion/scripts/build-and-check.mjs`, `npm test`, `npm run audit:docs`, `npm run pack:check`, `node scripts/verify-release.mjs --allow-untagged`) with `0` errors.
