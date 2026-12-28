# fresh-pc-readiness — Clean-Room Fresh-PC Cold-Start & Installer Readiness

**When to use:** Auditing clean-workstation bootstrap (`run.ps1`/`run.sh` or equivalent), automatic stale-binary detection and rebuild, checksum-verified asset fetch, pinned CI dependencies, green-baseline build/test, and folder-wide docs freshness (edit only Line 2).

```text
@gsd-t3-cockpit @drive-research-sync
Target: [OS_OR_LAUNCHER]

Assume the active locked project (`AGENTS.md`, `.agents/local/checklist.md`, `.planning/` workstreams). Audit clean-workstation cold-start readiness for the Line-2 target against live files and commands; report the pass/fail readiness matrix and hold hardening edits until approved via `approve-exec`.

Clean-Workstation Readiness Audit Steps:
1. **Ground in bootstrap & packaging surface:** Run 1-2 batched read-only checks (`run_command`, `<= 20`-line summaries) inspecting `git branch --show-current`, `git status --short`, `git log --oneline -15`, `AGENTS.md`, `.agents/local/checklist.md`, `state.validate --strict` (`valid === true && scope === "complete"`), launchers (`run.ps1`, `run.sh`, or repo entry scripts), installers, lockfiles, CI workflow definitions, and quickstart docs.
2. **Verify all 6 clean-room readiness gates:**
   - **Single-command bootstrap & quickstart parity:** Confirm a fresh checkout bootstraps cleanly on the Line-2 OS/launcher matching documented commands and exit codes with zero developer-only paths, hostnames, LAN IPs, or untracked local fixtures.
   - **Source-mtime stale-binary detection & rebuild:** Verify local launchers compare source and lockfile mtimes against built artifacts (rather than existence-only checks) and rebuild stale binaries cleanly from source.
   - **Checksum-verified asset fetch & secondary-config parity:** Verify downloaded models, binaries, or fixtures check cryptographic hashes (SHA-256) and fail closed on mismatch, and confirm secondary deployment, container, and installer configs plus deploy-bundle helpers stay in CI-verified parity with primary dev defaults.
   - **Pinned CI & lockfile determinism:** Verify reproducible lockfiles, pinned CI runner/action/runtime versions, and zero floating unpinned build dependencies.
   - **Green-baseline build, typecheck & populated E2E smoke:** Confirm full typecheck, build, primary test runner, and populated end-to-end launch smoke pass on live `HEAD` with graceful fallback when optional accelerators are absent.
   - **Mandatory testing docs & folder-wide docs freshness:** Verify `docs/how-to/testing-and-verification/` (landing `README.md`, Primary vs Secondary split, Operator-Word Verification Methods, Honesty Boundary table, script/CI inventory), landing `README.md`, quickstart, and sibling install guides match live scripts and pass link checks (`broken = 0`).
3. **Classify `EXTERNAL` hardware/service gates honestly:** Record any truly non-local hardware or credential requirement as an `EXTERNAL` row (gate, reason unrunnable locally, exact unblock command, owner; report `software-complete; release blocked on EXTERNAL rows` strictly when local gates pass). Map every failing gate to its owning `/gsd-workstreams` and GSD tier; hold edits, `git push`, tags, and deletes for approval.

Open your reply with `Verified against:` listing checked scripts, lockfiles, CI configs, commands, and short HEAD SHA, then present the gaps-first pass/fail readiness matrix, open `EXTERNAL` rows, and recommended hardening plan (`approve-exec`).

Done when: all 6 clean-workstation readiness gates and honest `EXTERNAL` classifications are verified against live files/commands with holds intact under `Verified against:`.
```
