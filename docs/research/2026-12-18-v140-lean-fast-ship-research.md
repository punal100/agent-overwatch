# Agent Overwatch v1.4.0 Research Brief - Lean Fast-Ship Overhaul

- **Date:** 2026-12-18
- **Target Release:** `v1.4.0` (queued after `v1.3.11`)
- **Scope:** 100% stack-agnostic and privacy-clean engineering harness design (zero downstream project names, IDs, hostnames, or model slugs).

## 1. Problem Statement (From Real-World Supervision Audits)

Real-world multi-agent supervision audits showed that heavy inner-loop ceremony consumed roughly 60-70% of wall-clock execution time without preventing real runtime defects:
- Per-branch read-only verifier ping-pong blocked merges over 3-line comments and stale doc phrasing after all functional code and tests passed.
- Commit-clock Fresh-Artifact checks rejected valid compiled binaries built minutes before `git commit`, triggering redundant full-suite rebuilds.
- Heavy per-commit/merge static checks, bloated `AGENTS.md` instructions, 20-minute polling cron alarms from stale local telemetry, mid-wave rotations orphaning children, and 7-9 fragmented worktrees created merge-conflict taxes and build-lock bottlenecks while real GPU/runtime/UI defects still slipped through until live testing.

## 2. Cited 2026 Literature & Failure-Point Prevention

| Failure Mode | Primary Source & Finding | Confidence | Concrete `v1.4.0` Prevention |
| --- | --- | --- | --- |
| Bloated `AGENTS.md` over-anchoring | **ETH Zurich & LogicStar.ai (`arXiv:2602.11988`, Feb 2026 - `AGENTBENCH`, 138 tasks / 12 repos):** Auto-generated/bloated context files reduced task success by ~3% and increased inference cost >20%; even human-written files raised cost up to 19% because agents over-obey listed tools (0.05 -> 2.5 calls/task). | HIGH | Hard-cap `AGENTS.md` templates to `<= 80` lines; strip inferable repo descriptions and ceremony blocks; keep only non-obvious tooling, hard invariants, and landmines. |
| Within-session compliance decay & context rot | **McMillan (`arXiv:2605.10039`, May 2026 - 1,650 sessions / 16,050 observations)** + **Chroma / Thoughtworks (2025-2026):** Compliance odds drop ~5.6% per generated step (`OR = 0.944`); verbose logs accelerate context rot faster than file length alone. | HIGH | Keep slices compact and self-contained, redirect verbose build/test output to `.cache/*.log`, and run fresh contexts per slice rather than mega-threads. |
| Self-inflicted retry amplification ("SkillBloat") | **SkillBloat (`arXiv:2608.21929`, Aug 2026):** Synthetic/false-positive linter errors trigger persistent retry loops, and loosely coupled micro-stages multiply read/report token overhead. | HIGH | Disable false-positive telemetry alarms (`SESSION_ROTATION_REQUIRED` / `RESEARCH_STALE` from frozen local state), keep 20m cron OFF by default, relax brittle byte-shaving caps, and avoid micro-slice proliferation. |
| Over-fragmented swarms losing under compute parity | **MultiLoop (Google Research, NeurIPS 2026, `arXiv:2611.15754`)** & **Tran & Kiela (`arXiv:2604.02460`, Apr 2026):** Unbounded multi-agent swarms burn extra compute without solving coordination failures and underperform cohesive execution under equal budgets. | HIGH | Cap parallel feature worktrees to `<= 3` disjoint domain/vertical slices (never file-level splits requiring glue lanes); keep small (`<= 5`-file) fixes single-agent; separate frontend/backend remote build locks. |
| `mtime`-only build freshness traps & KV-cache busting | **Build-freshness edge cases (`git checkout`/`rebase` mtime reset, NTFS/WSL2/SSH clock skew, regenerated `build.ninja`/`CMakeCache.txt`)** + **2026 harness KV-cache prefix stability:** `mtime` alone creates both false stale and false fresh verdicts; volatile timestamps in prompt prefixes bust KV-cache reuse. | HIGH | Pair tracked-source `source mtime <= binary mtime` (excluding generated build manifests) with a `.cache/build-stamp.json` tree/input hash (`git rev-parse HEAD:<subdir>`), and keep volatile state out of static prompt prefixes. |

## 3. Target `v1.4.0` Architecture Summary

- **Inner loop (`< 5s`):** `git diff --check`, privacy/secret scan, targeted tests for touched files, and verbatim `operator-words.md`.
- **Milestone/release closeout (explicit):** Full compiled/target-host GPU/runtime suite, cold-start launchability proof, live UI/output artifact check, single-flight Drive sync (`code/`, `INDEX.md`, `results/` + `_COMPLETE.json`, immutable `snapshots/`), and one focused Read-Only Release Audit blocking only on functional, test, security/privacy, or merge defects.
- **Tool-agnostic Web skills:** Strip tool/brand coupling (`agent-overwatch` / `overwatch.mjs` / `agent-harness` / `harness-upgrade`) out of `orchestrator/skills/` so external supervision enforces pure engineering standards cleanly.
