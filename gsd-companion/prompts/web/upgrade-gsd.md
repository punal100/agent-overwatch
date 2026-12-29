# upgrade-gsd — Upgrade Global @opengsd/gsd-core & Project Config

**When to use:** Upgrading the global `@opengsd/gsd-core` runtime, aligning project `.planning/config.json` and global local skills (`~/.gemini/config/skills/`, `~/.config/opencode/skills/`, `~/.agents/skills/`), or both (edit Line 2).

```text
@LocalPC @supervising-cockpit
Mode: [runtime-upgrade | project-upgrade | both] | Scope: [ALL_OR_WORKSTREAM]

Assume the locked project and follow `supervising-cockpit` (`references/routing-and-gates.md`). Execute Line-2 Mode across Line-2 Scope.

1. **Inspect State:** Check `node -v` (`>= 24.0.0`), `gsd-tools runtime-identity`, `.planning/config.json`, `agent-skills`, `state.validate --strict`, and skills in `~/.gemini/config/skills/`, `~/.config/opencode/skills/`, `~/.agents/skills/`.
2. **Runtime Upgrade (`runtime-upgrade` / `both`):** Run `npx @opengsd/gsd-core@latest --antigravity --opencode --global` (and re-run `--opencode --global` after `model_overrides`), installing all 3 gerund local skills across all three global skill dirs.
3. **Project Upgrade (`project-upgrade` / `both`):** Align `.planning/config.json` with `templates/planning-config.json` (`mode: "yolo"`, `parallelization: true`, `hooks.*`, `agent_skills`, safe opt-in probing defaults) and refresh `AGENTS.md`.

Open with `Verified against:` (Node version, GSD identity, `agent-skills` check, `state.validate --strict`, short `HEAD` SHA).

Done when: target upgrade mode completes cleanly with `0` `agent-skills` warnings and valid `.planning/` state reported under `Verified against:`.
```
