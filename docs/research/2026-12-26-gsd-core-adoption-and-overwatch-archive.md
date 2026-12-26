# Decision Note: Adopting `@opengsd/gsd-core` & Freezing `agent-overwatch`

- **Date (UTC):** `2026-12-26`
- **Status:** Final architectural decision — `agent-overwatch` frozen at `v1.4.0` as an archival reference; `docs/research/` preserved as an evergreen, never-archived research library.
- **Superseding Stack:** Global `@opengsd/gsd-core` across **Antigravity** and **OpenCode** inside **T3 Code**, paired with native per-harness MCP configurations.

---

## 1. Decision Summary

`agent-overwatch` is now **frozen / archived** at its clean shipped `v1.4.0` release rather than continuing into a custom `v1.5.0+` framework expansion. Active project workflows have moved to a simpler, upstream-maintained setup:

1. **Global `@opengsd/gsd-core` across both harnesses:** Install and run `@opengsd/gsd-core` globally across **Antigravity** and **OpenCode** inside **T3 Code** for structured phase discussion, research, planning, plan verification, execution, gap closure, and milestone lifecycle tracking.
2. **Native per-harness MCPs (zero custom orchestration bridge bloat):**
   - **OpenCode:** `context7` (up-to-date library/SDK docs), `gsd` (GSD workflow tooling), and `tinyfish` (live web search and page fetching).
   - **Antigravity:** native built-in `search_web` alongside `context7` and `gsd` (no redundant external web-search MCP wrapper needed).
3. **Evergreen `docs/research/` library:** All empirical context-engineering studies, dual-harness forensic supervision audits, trusted `/goal` pattern analyses, and standing architecture decisions from December 2026 are preserved permanently in [`docs/research/`](README.md) and will **never be archived or deleted**.

---

## 2. Why This Transition Wins (Synthesized From Empirical Audits)

Three weeks of live multi-project supervision audits (`2026-12-11` through `2026-12-26`) converged on four clear lessons:

- **Trusted upstream workflows beat bespoke parallel maintenance:** Operator-trusted `/goal` runs ([`2026-12-25-trusted-goal-patterns-analysis.md`](2026-12-25-trusted-goal-patterns-analysis.md)) succeeded reliably because `@opengsd/gsd-core` already provides role separation (`researcher`, `planner`, `plan-checker`, `executor`, `verifier`), disk-anchored `.planning/` state, deterministic drift checks, and explicit gap-closure loops out of the box. Rebuilding those same mechanisms as custom `.mjs` gates and bespoke prompt kits in `agent-overwatch` created dual-maintenance drag without outperforming native GSD.
- **Native per-harness MCPs eliminate bridge and approval-click friction:** The 14-hour forensic audit ([`2026-12-26-dual-harness-14h-forensic-and-prompt-md-gap-audit.md`](2026-12-26-dual-harness-14h-forensic-and-prompt-md-gap-audit.md)) showed that interactive Web-to-local MCP supervision imposed a `46.8%`–`84.2%` approval-click tax and split policy across Web skills, prompt packs, and local repo scripts. Running global `@opengsd/gsd-core` natively inside T3 Code with lean per-harness MCPs removes that extra coordination layer.
- **Right-sized native capabilities per harness:** Antigravity ships first-class `search_web`, while OpenCode pairs cleanly with `tinyfish`, `context7`, and `gsd`. Keeping each harness on its minimal native MCP set honors the `RAG-MCP` / minimal-tool-surface principle documented in our earlier research ([`2026-12-23-graphify-and-context-engineering-research.md`](2026-12-23-graphify-and-context-engineering-research.md)).
- **The empirical lessons remain permanently valuable:** Positive workflow framing, thin coordinators, strict `<= 20`-line subagent output contracts, independent read-only verification, quantitative visual/UI nitpick audits ([`2026-12-26-ui-ux-and-requirements-nitpick-audit-process.md`](2026-12-26-ui-ux-and-requirements-nitpick-audit-process.md)), honest `EXTERNAL`/`PARTIAL`/`DEFERRED` labeling, and zero-dependency cross-platform safety invariants transfer directly to `@opengsd/gsd-core` and any future coding-agent harness.

---

## 3. Repository Archival Policy

- **Codebase (`v1.4.0`):** Remains frozen as a clean, tested, zero-dependency Node.js `>= 20` reference implementation (`npm test`, `npm run audit:docs`, `npm run pack:check`, and `scripts/verify-release.mjs` passing with zero leaks).
- **Research Library (`docs/research/`):** Configured as an explicitly allowed Diataxis extra directory (`diataxisAllowedExtraDirs` includes `"research"`), linked from [`README.md`](../../README.md) and [`docs/README.md`](../README.md), and maintained as an **evergreen, never-archived** engineering knowledge base.
