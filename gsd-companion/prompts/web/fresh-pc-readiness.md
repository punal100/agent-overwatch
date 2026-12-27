# fresh-pc-readiness — Clean-Room Fresh-PC Cold-Start & Installer Readiness

**When to use:** Auditing whether a repository installs, bootstraps, and passes real populated end-to-end launch smoke cleanly on a brand-new workstation without developer paths, hidden state, or stub bypasses, and optionally hardening gaps through formal `@opengsd/gsd-core` plans (edit only Line 2 `Repo:` and `Mode:`).

```text
@gsd-t3-cockpit @drive-research-sync
Repo: [REPO_ROOT] | Mode: [ro-audit | harden]

Audit clean-room fresh-PC readiness at Line-2 repo root (`AGENTS.md`, `.agents/local/checklist.md`, `.planning/` workstreams, bootstrap/launch scripts, installers, lockfiles, packaging manifests, quickstart docs), applying Line-2 mode (`ro-audit`: pass/fail readiness matrix mapped to owning `/gsd-workstreams`, pause for `approve-exec`; `harden`: formal `@opengsd/gsd-core` gap plans in owning `/gsd-workstreams` + isolated T3 worktrees).

Steps:
1. **Ground in repo, GSD & launch surface:** Run 1-2 batched PowerShell 5.1 calls (`run_command`, `<= 20`-line Thin-Coordinator summaries) checking `git branch --show-current`, `git status --short`, `git log --oneline -15`, `git worktree list`, `AGENTS.md`, `.agents/local/checklist.md`, `.planning/STATE.md`, `.planning/workstreams/`, T3 threads (full untruncated IDs), `gsd-tools.cjs` `state.validate --strict` (`valid === true` AND `scope === "complete"`, `validate health`, `audit-open`), launch scripts (`run.ps1`, `run.sh`), installers, lockfiles, packaging manifests, and docs quickstart.
2. **Audit clean-room readiness gates:** Verify against real files and commands:
   - **Bootstrap & cold-start install parity:** Single-command bootstrap works from a fresh checkout across documented OS targets, matching quickstart docs and exit codes.
   - **Lockfile & dependency determinism:** Pinned lockfiles, runtime/engine constraints, and reproducible installs with zero unpinned drift.
   - **Zero developer leaks:** Zero hardcoded developer paths, hostnames, IPs, private model slugs, personal tokens, or untracked local-only fixtures required on startup.
   - **CPU-only fallback & populated E2E smoke:** Graceful CPU-only fallback alongside GPU paths, plus real populated E2E launch smoke with zero empty-state or stub bypasses.
   - **Honest `EXTERNAL` hardware gates:** Classify hardware/remote gates as `EXTERNAL` (gate, reason, exact unblock command, owner) and report `software-complete; release blocked on EXTERNAL rows` while any external gate stays open.
3. **Execute Line-2 mode:**
   - `ro-audit`: emit exact pass/fail readiness matrix with file/command evidence and owning `/gsd-workstreams`; hold edits/dispatches; pause for `approve-exec`.
   - `harden`: dispatch formal `@opengsd/gsd-core` gap plans in owning `/gsd-workstreams` + isolated T3 worktrees pinned with `GSD_WORKSTREAM`, `GSD_SESSION_KEY`, space-form `--ws`, root `.agents/local/` pointer, verbatim `modelSelection`, and `< 3,500`-char `/goal ` from `Drive _AI/Prompts/ALL-T3-GOALS.md`; keep root `PROJECT.md` untouched (`--no-transition`, `workflow.use_worktrees: false`), verify `state.validate --strict` (`valid === true` + `scope === "complete"`), YAML `status:` on `VERIFICATION.md`, and `fails_when`; keep LocalPC lightweight via VM offload; hold pushes, tags, deletes, and default-branch merges for approval. Emit an exact mutation ledger on a tool-call cap.

Open your reply with `Verified against:` listing checked paths, commands, full T3 IDs, and short HEAD SHA, then deliver the pass/fail readiness matrix, open `EXTERNAL` rows, owning `/gsd-workstreams`, and actions or holds (plus mutation ledger on cap).

Done when: all clean-room fresh-PC readiness gates and `EXTERNAL` classifications are verified, Line-2 actions complete with pushes/tags/deletes/merges held, and evidence appears under `Verified against:`.
```
