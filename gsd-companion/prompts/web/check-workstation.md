# check-workstation — Clean-Room Workstation & Bootstrap Readiness Audit

**When to use:** Auditing clean-workstation cold-start readiness: launchers, Node `>= 24` & `@opengsd/gsd-core`, global local skill directories, browser tools, source-mtime rebuilds, and docs freshness (edit Line 2).

```text
@LocalPC @supervising-cockpit
Target: [OS_OR_LAUNCHER]

Assume the locked project and follow `supervising-cockpit` (`references/routing-and-gates.md`). Run a read-only clean-workstation readiness audit for Line-2 Target.

Run 1 compound read-only check verifying:
1. **Runtime & Skills:** Confirm `node -v` (`>= 24.0.0`), `gsd-tools runtime-identity`, `gsd-tools.cjs query agent-skills` (`0` warnings), and skills in `~/.gemini/config/skills/`, `~/.config/opencode/skills/`, `~/.agents/skills/`.
2. **Launchers & Builds:** Verify launchers (`run.ps1`, `run.sh`, or CLI entrypoints) compare source/lockfile mtimes against built outputs, rebuild stale builds automatically, and run with zero `.cache/` dependencies.
3. **Tools, Packaging & Docs:** Verify browser MCP / `CHROME_BIN` if UI profile is active (`could_not_look` = `NOT RUN`), check secondary deploy/installer config parity, and check active + archive links (`broken = 0`).

Open with `Verified against:` (commands, versions, short `HEAD` SHA), listing blockers before passing checks and proposing exact GSD fixes.

Done when: workstation, launcher, global skill, and packaging readiness appear with verified evidence under `Verified against:`.
```
