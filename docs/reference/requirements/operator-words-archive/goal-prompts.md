# Recorded `/goal` prompts (numbered provenance archive)

> **Provenance notice:** Numbered `/goal` prompts recorded via `scripts/agent/record-prompt.mjs --kind goal`. These track session-level objectives and completion gates separately from Rank-1 verbatim human speech in [`../operator-words.md`](../operator-words.md).

### GP-01 (2026-12-15 12:35 UTC) — Implement and verify agent-overwatch v1.3.8 (feat/v1.3.8 worktree)

```text
Implement and verify `agent-overwatch` `v1.3.8` in this isolated `feat/v1.3.8` worktree off `origin/main`.
- **Rank-1 Operator Rule:** Zero project-specific hardcoding or repo names; make `v1.3.8` generically robust for any repo so future `upgrade --apply` runs stay 0-conflict and fast.
- **Scope (100% stack-agnostic):**
  1. **Declarative extensibility:** Generic `.agent-harness.json` hooks (`privacy.allowRules`, `privacy.ignorePathRegexes`, `audit.customChecks[]`, configurable req/archive matching) so repos never patch core `scripts/agent/*.mjs`.
  2. **Accurate `requirementBlockAudit`:** Parse structured status fields/tables/badges; zero false positives on prose/inline words (`partial`, etc.).
  3. **Steer & queue hygiene:** Default Prompt 8 and supervisor templates to `mode: "steer"` for active timer-loop threads; add safe handled-callback `t3_queue` hygiene.
  4. **Drive sync hardening:** Keep `--check-dedupe` strictly read-only (`--dedupe-mode list`); warn/migrate cleanly from legacy receipt schemas to `schemaVersion: 1`.
  5. **Upgrade verify tier:** Emit `manifest-clean` on `0` conflicts + 100% upstream SHA parity.
- **Constraints:** Worktree-only (no `main` merge, push, or tag). Add regression/property tests, update Diátaxis docs/CHANGELOG, pass `node --test`, `verify-release.mjs`, `overwatch.mjs audit --stage all --strict`, and `doctor --strict`. Reply `<= 10` bullets with SHA & exit codes.
```
