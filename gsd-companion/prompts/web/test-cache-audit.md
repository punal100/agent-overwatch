# test-cache-audit — Test Suite, .cache/ Graduation & Runner Wiring Audit

**When to use:** Auditing `.cache/` and non-`tests/` paths for ungraduated test/proof/parity/audit scripts plus auditing tracked `tests/` for orphaned suites unwired from primary test runners or CI, Nyquist/coverage gaps, missing `fails_when`, OS-portability leaks, and weak oracles, then optionally graduating and wiring fixes via formal `@opengsd/gsd-core` gap plans (edit only Line 2 `Repo:` and `Mode:`).

```text
@gsd-t3-cockpit @drive-research-sync
Repo: [REPO_ROOT] | Mode: [ro-audit | graduate]

Audit Line-2 repo root (`AGENTS.md`, `.agents/local/checklist.md`, `.planning/workstreams/`, test runners), running Line-2 mode (`ro-audit`: inventory, counts, classification table, pause for `approve-exec`; `graduate`: formal `@opengsd/gsd-core` gap plans in owning `/gsd-workstreams` + isolated T3 worktrees).

Steps:
1. **Inventory `.cache/` & non-`tests/` paths:** Run 1-2 batched PowerShell 5.1 calls (`run_command`, `<= 20`-line Thin-Coordinator summaries) checking `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.agents/local/checklist.md`, T3 threads (full untruncated IDs), and `gsd-tools.cjs` `state.validate --strict` (`valid === true` AND `scope === "complete"`). Enumerate `.cache/` (excluding third-party vendor caches and critic exports) and paths outside `tests/` for untracked `.py`/`.mjs`/`.js`/`.ts`/`.ps1`/`.sh` test, proof, parity, leak, and audit scripts left ungraduated after one-off runs.
2. **Audit tracked `tests/` & runner wiring:** Inspect tracked `tests/` (`tests/e2e/`, `tests/ui-e2e/`, `tests/integration/`, `tests/scenarios/`, `tests/README.md`, `docs/reference/testing/`) for: orphaned tracked suites unwired from primary runners (`package.json` scripts, CTest/`CMakeLists.txt`, `pytest`/`pyproject.toml`, `go test`, `cargo test`, CI workflows); missing requirement/entrypoint coverage vs `.planning/workstreams/*/REQUIREMENTS.md` + `AGENTS.md` + `.agents/local/checklist.md`; Nyquist `/gsd-validate-phase` gaps; missing `fails_when` (`check verify-failure-directions`); OS-portability leaks (hardcoded hostnames, IPs, local paths, host-named subdirs, internal wave/prompt IDs); and vacuous, mocked, or threshold-relaxed oracles.
3. **Classify every item:** Assign one verdict + owning `/gsd-workstreams`: `Graduate to tracked tests/` | `Wire orphaned tracked test into runner/CI` | `Missing coverage / weak oracle` | `One-off scratch (hold delete for approval)`.
4. **Execute Line-2 mode:**
   - `ro-audit`: report full inventory, `.cache/` vs `tests/` counts, classification table, and owning `/gsd-workstreams`; hold edits/launches/deletes; pause for `approve-exec`.
   - `graduate`: dispatch formal `@opengsd/gsd-core` gap plans in owning `/gsd-workstreams` + isolated T3 worktrees pinned with `GSD_WORKSTREAM`, `GSD_SESSION_KEY`, space-form `--ws`, root `.agents/local/` pointer, verbatim `modelSelection`, and `< 3,500`-char `/goal ` from `Drive _AI/Prompts/ALL-T3-GOALS.md`; keep root `PROJECT.md` untouched (`--no-transition`, `workflow.use_worktrees: false`), verify `state.validate --strict` (`valid === true` + `scope === "complete"`), YAML `status:` on `VERIFICATION.md`, and `fails_when`; keep LocalPC lightweight via VM offload; hold deletes, `git push`, and default-branch merges for approval. Emit an exact mutation ledger on a tool-call cap.

Open your reply with `Verified against:` listing checked paths, commands, full T3 IDs, short HEAD SHA, and `.cache/` vs `tests/` counts, then deliver the classification table, owning `/gsd-workstreams`, and executed actions or holds (plus mutation ledger on cap).

Done when: `.cache/` scripts and tracked `tests/` runner/CI wiring, Nyquist/coverage, `fails_when`, portability, and oracle quality are audited, Line-2 actions complete with holds intact, and evidence appears under `Verified against:`.
```
