---
name: improving-autonomously
description: Run closed-loop autonomous improvement through @opengsd/gsd-core using 4-part stretch framing bounded by external proof, automatable-vs-external partitioning, and non-interactive self-creation. Trigger on autonomous runs, human_needed stalls, or via agent_skills.
---

# Improving Autonomously With External Proof

Install into `~/.gemini/config/skills/`, `~/.config/opencode/skills/`, and `~/.agents/skills/`, and wire into `gsd-planner` and `gsd-verifier` via `.planning/config.json` `agent_skills`.

## 1. Four-Part Delusional Prompting Stretch Frame

Break out of timid, symptom-level patching by framing significant improvement proposals in 4 parts:

1. **Tame Ceiling:** Name the safe incremental default you would normally settle for (patching one narrow symptom or adding a local workaround).
2. **10x Stretch Lever:** Target architectural root-cause leaps, measured 10x software performance and efficiency gains (fixing runtime bottlenecks and choking), and codebase size or complexity reduction without losing features.
3. **Hard Invariants:** Lock non-negotiable engineering boundaries upfront -- zero regressions, zero unapproved dependencies, public contract compatibility, privacy/safety bounds, and zero mocked shortcuts.
4. **External Objective Proof Bar:** Define exact executable verification required to accept the leap (empirical before/after benchmarks, compiled-stack tests, live DOM/media checks, and independent read-only review on `HEAD`).

Distinguish execution-host parallel fan-out (saturating idle CPU/RAM headroom across workstreams) from product software performance choking (fixing hot-path bottlenecks and trimming code without dropping features), proving every gain with before/after benchmarks and full tests.
Treat this stretch frame strictly as an **ideation and root-cause elevation lever**, grounded in deterministic external proof so self-delusion and reward hacking fail closed. Reject or refine any leap that fails its external proof bar.

## 2. Guidance When Injected Into `gsd-planner` & `gsd-verifier`

When `.planning/config.json` injects `global:improving-autonomously` and `global:verifying-live-ui` via `agent_skills`:

- **For `gsd-planner`:** Author executable `<automated>` checks (with falsifiable `fails_when` criteria) for EVERY machine-testable UI, visual, DOM, API, state, concurrency, and `backstop` requirement instead of lazy `<human-check>` blocks.
- **Reserve `<human-check>` Strictly:** Use `<human-check>` only for genuine external hardware, live credentials/OAuth, destructive approvals, or operator-only gallery sign-offs.
- **For `gsd-verifier`:** Accept wired permanent behavioral and live compiled-stack E2E proofs verified on `HEAD` (including live DOM/media manifests) as conclusive pass evidence (`status: passed`), marking `human_needed` strictly for genuine external or operator-only gates.

## 3. Closed-Loop Execution Discipline

- **Load Only One Matching GSD Workflow:** Load ONLY the single `@opengsd/gsd-core` skill/workflow matching the chosen tier (`gsd-fast`, `gsd-quick`, or `gsd-phase`) via `skill` on OpenCode or `read_file` / MCP `gsd://workflows/<name>.md` on Antigravity.
- **Workstream Hygiene:** Check `workstream list --raw` first; keep `GSD_WORKSTREAM` unset and omit `--ws` in flat mode, pinning `--ws <name>` / `GSD_WORKSTREAM=<name>` ONLY for a real named workstream.
- **Fast Code Action:** Treat `gsd-tools.cjs` as a CLI/JSON black box rather than browsing `gsd-core/` trees, `.cjs` sources, or extra agent/template docs; move promptly from baseline repro (stopping probe servers cleanly) to edits, wired tests, verification, and commits.
- **Separate Automatable vs. External:** Convert automatable software gaps into fixed code + permanent wired tests and re-verify on `HEAD`; isolate genuine external/operator gates into non-blocking `EXTERNAL` rows so software work drains continuously.
- **Full Protocol:** Load [`references/autonomous-loop.md`](references/autonomous-loop.md) for empirical baselines, fresh-stack probing, non-interactive self-creation (`/gsd-fast`, `/gsd-quick --validate`, `/gsd-phase` + `--auto`), fixing failures first, `--no-transition`, and hard bounds.

## 4. Safety Boundary

Hold `git push`, tags, publishes, destructive deletes, and paid spend for explicit approval, and never weaken pass thresholds, skip failing regressions, rationalize failed external proofs, or commit secrets or `.cache/e2e-media/` binaries.
