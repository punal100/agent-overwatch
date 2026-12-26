# Decision Note: Lean `.mjs` Gate Architecture & Selective `gsd-core` Patterns (`v1.5.0`)

- **Date (UTC):** `2026-12-22T13:16Z`
- **Scope:** `agent-overwatch` harness design reference ONLY (never inject `gsd-core` references into downstream user projects — keep downstream repos zero-deadweight).
- **Local Reference Inspected:** `@opengsd/gsd-core` (`v1.25.0`, MIT — local reference clone `gsd-core/`)

---

## 1. Core Design Conclusion (Proven Across Live Projects)

1. **Prose rules in `AGENTS.md` drift under long contexts; small mechanical `.mjs` gates hold (`0` violations once enforced).**
2. **Large CLI wrappers go unused in a T3 Code + direct `rclone` workflow** — `t3-ctl.mjs` (`1,482` LOC), `drive-code-sync.mjs` (`1,772–1,909` LOC), and `query-reqs.mjs` (`175–180` LOC) are deadweight in default T3 installs and should be retired.
3. **Every `.mjs` gate must stay zero-dependency, `< 5 s`, and prove itself via positive-control tests** that drive the gate red on violating fixtures before passing on clean fixtures.

---

## 2. Four Patterns to Adopt From `gsd-core` (for `agent-overwatch` `v1.5.0`)

| Pattern | Reference in `gsd-core` | How to Implement Leanly in `agent-overwatch` |
| --- | --- | --- |
| **1. Positive-Control Gate Ratchet** | `scripts/lint-gate-positive-control.cjs`, `scripts/lint-planning-document-positive-control.cjs` | Require every shipped `.mjs` hygiene gate (`check-internal-ids.mjs`, `audit-guard.mjs`, `record-requirement.mjs`, `record-prompt.mjs`) to have a unit test in `agentScripts.test.mjs` that constructs realistic violating fixtures, asserts the gate fails **RED** on every rule, and asserts **GREEN** on clean fixtures + the live repo. |
| **2. Single Write Path & Atomic Requirements** | `gsd-core/templates/requirements.md`, `scripts/lint-state-write-path-drift.cjs` | Upgrade `record-requirement.mjs` to validate atomic 1-line requirements (`<= 240`-char text / `<= 320`-char line), reject embedded test/run receipt dumps (`CTest`, `Vitest`, `SHA-256`, `RC0`, `rclone check`), and insert strictly above `## v2` / `## Historical Requirements Archive` so rows never orphan at EOF. Keep run receipts exclusively in `IMPLEMENTATION-STATUS.md` and dated Drive `results/`. |
| **3. Modular Progress Folders (`inferences/` + `todos/`)** | `gsd-core/workflows/add-todo.md`, `gsd-core/references/compact-content-gate.md`, `gsd-core/references/context-budget.md` | Replace single bloated `PROMPT-INFERENCES.md` mega-tables with a slim pointer index (`<= 6 KB`) + domain subfolders `docs/progress/inferences/<domain>/README.md` (`<= 15 KB`/shard). Replace passive `TODO.md` mirrors with an actionable board (`< 5 KB`) linking domain-named task files in `docs/progress/todos/pending/` -> moved to `todos/done/` once their acceptance oracle passes. |
| **4. Progress-Budget & Drift Gate (`auditProgressHygiene`)** | `scripts/lint-evaluation-scope-drift.cjs`, `scripts/lint-planning-prompt-drift.cjs` | Add `auditProgressHygiene()` directly inside `audit-guard.mjs` (and downstream `docs-and-schema-audit.mjs`) enforcing: `GOAL.md` & `TODO.md` `<= 5 KB`, `PROMPT-INFERENCES.md` `<= 6 KB`, `inferences/**/*.md` `<= 15 KB`, `REQUIREMENTS.md` atomic line cap (`<= 320` chars) & zero orphaned rows below archive/footer, domain-only `todos/` filenames (zero `PNN`/`WaveN`/`StepN` IDs), and zero `scheduled-task:` / legacy harness / private model-slug leaks in active progress files. |

---

## 3. Target Lean `.mjs` Toolset for `agent-overwatch` `v1.5.0` (T3 Code Default Install)

### Keep & Wire Into `npm run check:hygiene` (`< 5 s` total)

| Script | Responsibility | Positive-Control Requirement |
| --- | --- | --- |
| `record-prompt.mjs` | Rank-1 verbatim `operator-words.md` recorder + `< 15 KiB` auto-archiver + path redaction | Rejects AI packets; drains oldest entries cleanly under byte ceiling |
| `record-requirement.mjs` | Rank-2 atomic 1-line `REQUIREMENTS.md` CLI (`list`, `add`, `status`, `archive`) | Rejects `> 240`-char text & receipt dumps; inserts strictly inside active v1 region |
| `check-internal-ids.mjs` | Portable filename + non-comment executable-code scanner banning hardcoded internal prompt/wave/step/tracker IDs | Flags dirty fixtures across C-like/JS/Python/shell; allows comments, hex, quantiles (`p95`) |
| `audit-guard.mjs` + `privacy-scan.mjs` | Fast `< 5 s` doc link, encoding, privacy/leak, and `auditProgressHygiene()` budget/orphan gate | Drives red on broken links, path/task-ID/harness leaks, oversized progress docs, and bloated requirements |
| `fs-git-safety.mjs` & `harness-config.mjs` | Zero-dependency shared git/path safety and config helpers | Validates config bounds and path containment |
| *(Opt-in frontend only)* `code-outline.mjs` | `--tokens-check` UI token hygiene (`rawHex = 0`, `font < 12px = 0`) | Only installed when a project opts into frontend UI token checks |

### Retire From Default T3 Code Install

- `t3-ctl.mjs` (`1,482` LOC) — superseded by T3 Code MCP tools.
- `drive-code-sync.mjs` (`1,772–1,909` LOC) — superseded by direct single-flight `rclone` + `rclone check`.
- `query-reqs.mjs` (`175–180` LOC) — superseded by direct reads of lean `< 15 KB` `operator-words.md` and atomic `REQUIREMENTS.md`.

---

## 4. What NOT to Copy From `gsd-core` (Anti-Bloat Guardrails)

- **No mega-CLI router:** Never build a `360 KB` command router (`gsd-tools.cjs`) or `664 KB` monolithic `CONTEXT.md`.
- **No `49 KB` role prompt manuals:** Keep `AGENTS.md` `<= 65` lines and every `/goal ` pointer `< 4,000` chars.
- **No 50+ AST/ESLint meta-linters or runtime-discovery bash wrappers:** Those exist because `gsd-core` targets 15+ runtimes with compiled TypeScript plugins. `agent-overwatch` targets **T3 Code only**, zero runtime dependencies, and plain readable Node.js `>= 20` `.mjs` scripts.
- **Never mention `gsd-core` in downstream projects:** Keep downstream repos completely free of external meta-framework jargon.

## Addendum (2026-12-24 17:46 UTC) — Task Board Parity (`sync-todo.mjs` + Hardened `auditTodoParity`)

- Added `scripts/agent/sync-todo.mjs` (`--check`, `--write`, `--complete <file.md>`) alongside `record-prompt.mjs` and `record-requirement.mjs` so `docs/progress/todos/{pending,done}/` is the single source of truth for `docs/progress/TODO.md`.
- Hooked `auditTodoParity(repoRoot)` directly into `auditProgressHygiene()` (`docs-and-schema-audit.mjs` / `audit-guard.mjs`) to fail closed on missing/closed `Status:` headers in `todos/pending/`, unlinked pending tasks, board-vs-file status drift, unlinked inline completion dumps in `## Completed & Archived`, and unindexed `todos/done/*.md` files.
- Canonical project-agnostic `.mjs` reference published to the shared prompt library (`agent-scripts-reference.md`) and mirrored in `agent-overwatch` `feat/v1.5.0` `docs/reference/cli-tools.md` & `docs/reference/cli/drive-sync-and-privacy.md`.
