# Research: Code-Graph Middleware (`Graphify-Labs/graphify`) vs. 2026 Empirical Context Engineering

- **Date (UTC):** `2026-12-24` (audited `2026-12-23` against two active multi-language monorepos)
- **Verdict:** **Skip integrating `graphify` into agent workflows, MCP servers, or git.** For active multi-language monorepos, static tree-sitter JSON graphs add stale-index drift, extra runtime/skill overhead, and negligible answer-quality lift compared to `rg`, compiler-exact LSPs, and lean modular docs. (Optional manual one-off `graph.html` exploration into gitignored `.cache/` only.)

---

## 1. Fit Against Real Active Monorepos (Measured Live `2026-12-23`)

| Dimension | Project A (3D / CV / Native Stack) | Project B (Multi-Camera Video Appliance) | Implication for Static Code Graphs |
| --- | --- | --- | --- |
| **Scale & Languages** | `2,407` tracked files, `1.08M` LOC across 6+ stacks (Go, JS/React, C++, Rust, Python, Kotlin) | `2,464` tracked files, `498K` LOC across C++20, TypeScript/React, Python, Shell | Tree-sitter AST graphs stay single-language and miss cross-process RPC, sidecar, HTTP/WHEP, and CMake/launcher seams. |
| **Commit Velocity (7d)** | `1,028` commits (`6,842` total) across parallel worktrees | `579` commits (`3,168` total) across parallel worktrees | Static `graph.json` goes stale constantly under `80–150` commits/day; incremental graph updates have open edge-dropping bugs (`#6277`, `#6275`, `#6273`, `#6231`, `#6258`). |
| **Dominant Defect Class** | Geometry/calibration math, deterministic GPU kernels, masking, concurrency | Real-time video pipelines, concurrency, multi-platform launchers, live UI parity | Resolved by real compiler/runtime/E2E execution feedback rather than static AST adjacency. |
| **Docs Corpus** | `340` `docs/*.md` (`7.9 MB`) | `923` `docs/*.md` (`17.3 MB`) | LLM semantic graph passes over docs burn tokens duplicating pointer-only `INDEX.md` + `inferences/` + `todos/pending/` while re-injecting archived noise. |

---

## 2. Independent 2026 Benchmarks & Practitioner Findings

- **Viral `"71.5x fewer tokens"` claim not reproduced independently (`MEDIUM-HIGH`):** Originated from author-selected single-query payload ratios rather than full end-to-end coding-agent trajectories.
- **Sealed multi-tool agent benchmark (`r/LLMDevs`, Sep 2026 — `42` tasks, `1,129` graded runs, `HIGH`):** No code-graph tool hit `60%+` token savings; best output-token reduction was `~32%` (`repowise`) / `24.4%` (`CodeGraph`), blind-judge answer quality matched a bare agent (`-0.04` to `-0.25` on a 10-pt scale), and Graphify served `34.5` files for `0.546` retrieval accuracy while being skipped on `12/15` questions in one harness.
- **Large-repo scaling & reliability (`kotharitechnotrick`, Sep 2026; `PipesHub` SCIP benchmark, Oct 2026 — `HIGH`):** Graphify indexed `571` files in `46.8 s` (`12 MB`) and `~28K` files in `37 min` (`1.5 GB`), failed 2-hop blast-radius queries once its JSON index hit its safety cap, and was slowest on large repos (`1,880 s` vs `110 s` for SQLite-backed `codebase-memory-mcp`) while trailing on relationship F1 on `8/9` repos.
- **Practitioner consensus (`MEDIUM`):** Developers on active monorepos reported wrong cluster selection, rebuild overhead exceeding plain `rg` savings, git churn, and lower symbol precision than compiler-backed LSPs (`clangd`, `gopls`, `rust-analyzer`, `tsserver`).

---

## 3. Seven Empirical 2026 Context-Engineering Pillars (What Actually Works)

1. **Short working contexts & proactive rotation (`Chroma`, 2026 — `HIGH`):** All `18/18` tested models degraded as context lengthened, with U-shaped middle-of-context loss. Supports `< 4,000`-char `/goal ` pointers, `>= 1,000`-item T3 rotation, and `~60–100`-turn Web chat handoffs.
2. **Minimal, human-written, prefix-stable `AGENTS.md` (`ETH Zurich, ICLR 2026` — `HIGH`):** Verbose LLM-generated context files raised cost **`+20–23%`** and added `+2.5–3.9` steps with zero success gain; concise human-written guides improved pass rates (`+4%`) and preserved prompt-cache hits.
3. **Just-in-time retrieval over preloaded graphs (`Anthropic Context Engineering`, 2026 — `HIGH`):** Keep compact pointers in context and fetch exact files on demand via `rg` / `git grep` (zero stale index).
4. **Quiet, real execution feedback (`Self-Debugging, ICLR 2024` — `HIGH`):** Direct failing compiler/test output improves fix accuracy up to `+12%`; tailing `.cache/*.log` keeps passing noise out of context.
5. **Isolated exploration & independent critics (`Anthropic Multi-Agent`, 2026 — `HIGH`):** Delegating exploration and review into separate context windows returning distilled `1–2K` summaries prevents dead-end pollution (`+90.2%` on breadth-first workloads).
6. **Minimal tool & skill surface (`RAG-MCP`, 2026 — `HIGH`):** Trimming irrelevant tool/skill schemas raised selection accuracy from `13.6%` to `43.1%` and cut prompt tokens `> 50%`.
7. **Small incremental lessons with provenance (`ACE, ICLR 2026` — `HIGH`):** Appending focused decision/inference notes gained `+10.6%` over rewriting monolithic summaries — directly matching modular `docs/progress/inferences/` and Drive `docs/decisions/`.

---

## 4. Recommended Alternative for Large Multi-Language Repos

- Keep `rg` + modular `docs/progress/` + fast mechanical `.mjs` hygiene gates + real compiler/test oracles as the primary workflow.
- If cross-file symbol navigation becomes a real bottleneck on `500K–1M+` LOC stacks, add **compiler-exact LSPs** (`clangd`, `gopls`, `rust-analyzer`, `tsserver`) rather than a heuristic tree-sitter JSON graph.
