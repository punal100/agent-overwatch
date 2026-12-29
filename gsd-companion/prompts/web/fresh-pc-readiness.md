# fresh-pc-readiness — Clean-Room Fresh-PC Cold-Start & Installer Readiness

**When to use:** Auditing clean-workstation bootstrap (`run.ps1`/`run.sh`), `@opengsd/gsd-core >= 1.26.0` hooks & browser MCP readiness, local skill installs, source-mtime rebuilds, checksum-verified asset fetch, pinned CI dependencies, green-baseline build/test, and folder-wide docs freshness (edit only Line 2).

```text
@gsd-t3-cockpit @drive-research-sync
Target: [OS_OR_LAUNCHER]

Assume the active locked project (`AGENTS.md`, `.planning/STATE.md`, standing `.agents/local/checklist.md`, `.planning/` workstreams). Audit clean-workstation cold-start readiness for Line-2 target against live files and commands; report the readiness matrix and hold edits until approved via `approve-exec`.

Clean-Workstation Readiness Audit Steps:
1. **Ground in bootstrap, hooks, MCPs & packaging:** Run 1-2 compound read-only checks (`run_command`, `<= 20`-line summaries): branch, `git status --short`, `git log --oneline -15`, `AGENTS.md`, `.agents/local/checklist.md`, `node --version` (Node.js `>= 24.0.0` for `@opengsd/gsd-core >= 1.26.0`), `gsd-tools runtime-identity`, `.planning/config.json`, `state.validate --strict` (`valid === true && scope === "complete"` on active phases; `"unscoped"` valid on fresh repos), `~/.gemini/config/hooks.json`, `~/.gemini/antigravity/mcp_config.json`, `~/.config/opencode/opencode.json`, `~/.agents/skills/{local-orchestrator,e2e-human-verifier}/SKILL.md`, launchers (`run.ps1`, `run.sh`), lockfiles, CI, and quickstarts.
2. **Verify all 7 clean-room readiness gates:**
   - **Single-command bootstrap & parity:** Fresh checkout bootstraps cleanly on Line-2 OS/launcher matching documented commands with zero developer paths, hostnames, LAN IPs, or untracked fixtures.
   - **GSD runtime, hooks, skills & probing:** Node.js `>= 24.0.0` + `@opengsd/gsd-core >= 1.26.0` hooks load, `.planning/config.json` sets `hooks.workflow_guard`, `hooks.community`, `workflow.text_mode`, `ai_integration_phase`, `windows_enforce`, `compact_content`, both non-`gsd-` skills (`local-orchestrator`, `e2e-human-verifier`) are installed, `CHROME_BIN` is set for `ui_interaction_capture`, and DevTools + automation MCPs (`tier: "full"`, `onError: "skip"`) are live (`could_not_look` = `NOT RUN`).
   - **Source-mtime stale-binary detection:** Launchers compare source/lockfile mtimes against built artifacts and rebuild stale binaries cleanly.
   - **Checksum fetch & secondary-config parity:** Downloads verify SHA-256 hashes; secondary deployment, container, and installer configs plus deploy bundles match primary defaults in CI.
   - **Pinned CI & lockfiles:** Reproducible lockfiles, pinned CI versions, zero unpinned deps.
   - **Green baseline & E2E smoke:** Typecheck, build, primary runner, and E2E smoke pass on `HEAD` on ephemeral ports with graceful fallback when optional accelerators are absent.
   - **Mandatory testing docs:** `docs/how-to/testing-and-verification/` (`README.md`, Primary vs Secondary, Operator-Word Verification Methods, Honesty Boundary, CI inventory), root `README.md`, and sibling guides match live scripts (`broken = 0`).
3. **Classify `EXTERNAL` gates honestly:** Record non-local hardware/credential checks as `EXTERNAL` (gate, reason, unblock command, owner; `software-complete; release blocked on EXTERNAL rows` strictly when local gates pass). Map failures to `/gsd-workstreams` and GSD tier; hold edits, `git push`, tags, deletes.

Open your reply with `Verified against:` listing checked scripts, hooks/MCPs, lockfiles, CI configs, commands, and HEAD SHA, then present the gaps-first readiness matrix, `EXTERNAL` rows, and `approve-exec` plan.

Done when: all 7 clean-workstation gates and honest `EXTERNAL` rows verify against live files/commands with holds intact under `Verified against:`.
```
