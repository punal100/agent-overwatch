# Unified T3-First MCP & Canonical Skill-Root Setup

Configure one T3 Code control plane for both Antigravity and OpenCode, keep one canonical per-project skill directory and one canonical global skill directory, and verify that T3-spawned OpenCode subagents inherit both the T3 MCP tools and the shared skills. Use this guide when multiple agents and provider-specific folders have drifted into conflicting MCP servers, duplicate plugins, or divergent skill copies.

The recommendation is to centralize MCP servers and skills in T3 Code and the shared `.agents/skills/` roots. **Never disable OpenCode model providers as part of this setup** - provider entries are user assets, while duplicate MCP/plugin registrations and duplicate skill copies are the redundant layers to remove.

## 1. Use One MCP Control Plane in T3 Code

1. Update T3 Code and enable the MCP gateway in its userdata settings (`~/.t3/userdata/settings.json`), or through **Settings -> MCP Servers**:
   ```json
   {
     "mcpGatewayEnabled": true
   }
   ```
2. Register shared MCP servers once in T3 Code (**Settings -> MCP Servers**, `${ENV_VAR}` references or T3 secret storage - never plaintext secrets). Keep only the servers your workflows actually use; for a free-only search+fetch wrapper, expose only those tools. Confirm the registry with `t3_mcp_servers_read` or `t3_mcp_server_update` instead of hand-editing provider configs.
3. Disable duplicate user-added MCP servers and plugins in OpenCode by editing `~/.config/opencode/opencode.json`. Remove user-added `mcp.<name>` entries and duplicate plugins while leaving **model providers enabled and untouched**:
   ```json
   {
     "mcp": {},
     "plugin": []
   }
   ```
   Preserve any `provider` / model-provider configuration in that file. Disabling a provider is not part of this setup.
4. Disable duplicate user-added MCP servers and plugins in Antigravity by editing `~/.gemini/config/config.json` and `~/.gemini/config/mcp_config.json`. Remove duplicate MCP server entries and user-added plugins while leaving provider/model settings intact:
   ```json
   {
     "mcpServers": {}
   }
   ```
5. Restart or reconnect the T3 provider session so it reads the single T3 MCP registry. Keep `mcpGatewayEnabled: true`; T3 injects the configured MCP servers into the providers it launches.

## 2. Keep One Canonical Per-Project Skill Directory

1. Keep every project-level skill under `<repo>/.agents/skills/<name>/SKILL.md`. `agent-overwatch init`, `adopt`, and `upgrade` scaffold `repo-guardrails/SKILL.md` and the optional `repo-ui-audit/SKILL.md` there; replace their `<placeholder>` values with repository facts.
2. Remove duplicate project-level skill copies from provider-specific folders: `.opencode/skills/`, `.claude/skills/`, `.gemini/skills/`, and `.codex/skills/`. Do not leave symlinks in any of those paths; both OpenCode and Antigravity read the canonical `.agents/skills/` directory directly.
3. Verify the tree contains only the canonical directory and real files:
   ```bash
   find <repo>/.agents/skills -maxdepth 2 -type f -name SKILL.md
   test ! -e <repo>/.opencode/skills && test ! -e <repo>/.claude/skills \
     && test ! -e <repo>/.gemini/skills && test ! -e <repo>/.codex/skills
   ```
   On Windows PowerShell, use `Get-ChildItem -Recurse <repo>\.agents\skills -Filter SKILL.md` and `Test-Path` for the same checks. `node scripts/agent/overwatch.mjs doctor --repo <repo> --strict` and `overwatch.mjs audit --repo <repo> --strict` report `duplicate-skill-dirs` when legacy provider skill directories coexist with the canonical root.
4. Keep the owning role workflow in the global skill (next step) and keep only repository-specific frozen files, cache environment rules, forbidden UI copy, and guard commands in `repo-guardrails` / `repo-ui-audit`.

## 3. Keep One Canonical Global Skill Directory

1. Use `~/.agents/skills/` as the single global skill root. OpenCode discovers it natively. Populate it with the five canonical T3 role skills using the opt-in sync command (dry-run is the default):
   ```bash
   agent-overwatch skills list
   agent-overwatch skills sync
   agent-overwatch skills sync --apply
   ```
   `agent-overwatch skills sync --apply` uses the installed package's bundled `harness/skills/`; inside an `agent-overwatch` checkout, repo-local `node scripts/agent/overwatch.mjs skills sync --apply` resolves that checkout's bundled `harness/skills/`. Outside an `agent-overwatch` checkout, repo-local `node scripts/agent/overwatch.mjs skills sync --source <path-to-agent-overwatch>/harness/skills --apply` requires `--source` outside an `agent-overwatch` checkout because the copied runner has no bundled `harness/skills/`. Use `--dir <path>` for a custom target; unrelated user skills in `~/.agents/skills/` are never removed, and `.overwatch-skills-manifest.json` records managed file hashes.
2. Point Antigravity at the same canonical directory with one absolute-path pointer entry in `~/.gemini/config/skills.json` - no file copies and no symlinks:
   ```json
   {
     "skills": [
       { "path": "<HOME>/.agents/skills" }
     ]
   }
   ```
   Replace `<HOME>` with the absolute user home directory. T3 mirrors the pointer into its Antigravity profile; the skill files stay in `~/.agents/skills/` only.

## 4. Hide Lingering OpenCode Skills and Clear Provider Caches

1. Add explicit OpenCode permission rules in `~/.config/opencode/opencode.json` so built-in, auto-scanned, plugin-injected, or cached skills cannot linger. Deny skills by default, allow only the canonical roots, and allow reads from `~/.agents/skills/*`:
   ```json
   {
     "permission": {
       "skill": {
         "*": "deny",
         "overwatch-*": "allow",
         "repo-*": "allow"
       },
       "read": {
         "~/.agents/skills/*": "allow"
       },
       "external_directory": {
         "~/.agents/skills/*": "allow"
       }
     }
   }
   ```
   The glob syntax for `permission.skill`, `permission.read`, and `permission.external_directory` follows the installed OpenCode version; verify with `opencode --version` and a fresh T3-spawned OpenCode thread. Keep provider/model entries enabled in the same file.
2. Clear cached provider skill/MCP state after changing config:
   ```bash
   rm -f ~/.t3/caches/opencode.json ~/.t3/caches/antigravity.json
   ```
   On Windows PowerShell: `Remove-Item -Force -ErrorAction SilentlyContinue "$HOME/.t3/caches/opencode.json", "$HOME/.t3/caches/antigravity.json"`. Reopen the T3 provider session after clearing the caches.
3. Confirm only the intended skills remain visible to the provider. If an unwanted skill still appears, re-check for a duplicate copy under a provider folder, a lingering plugin entry, and the deny rules before restarting.

## 5. Match Skills to Active MCP Tools

Keep only skills whose tool surface is actually exposed by the active MCP servers. Skill-to-MCP parity prevents the model from planning around tools it cannot call.

1. List the active T3 MCP servers and tools (`t3_mcp_servers_read` or T3 **Settings -> MCP Servers**).
2. For a free-only search+fetch MCP wrapper, keep only the trimmed search/fetch skill under `~/.agents/skills/` (and any repository skill that uses it). Remove skills for paid automation, browser control, site monitors, dataset pipelines, authenticated services, and deep-research workflows that the free wrapper does not expose.
3. Remove unmatched skill directories from `~/.agents/skills/`, `<repo>/.agents/skills/`, and any legacy provider folder. Do not compensate by disabling providers; prune only the mismatched skill bundles and duplicate MCP/plugin entries.
4. Re-run `agent-overwatch skills list` and confirm every remaining skill maps to an active T3 MCP tool or a repository-local guardrail.

## 6. Verify T3-Spawned OpenCode Subagent Inheritance

1. Clear the provider caches from step 4 and start a fresh T3 thread with `provider` set to OpenCode in a worktree for a small test repository (`<repo>`).
2. In the new thread, confirm T3 MCP tools are available (for example, call `t3_mcp_servers_read` through the inherited T3 connector or invoke one read-only tool from the active MCP server) and confirm the injected skills are discoverable:
   - `~/.agents/skills/<name>/SKILL.md` for the five canonical T3 role skills;
   - `<repo>/.agents/skills/repo-guardrails/SKILL.md` and, when present, `<repo>/.agents/skills/repo-ui-audit/SKILL.md`.
3. Ask the subagent to read one canonical skill path and report its `name` frontmatter, then confirm the parent sees the child with `t3_thread_list(includeSubagents=true)`. The child must not fall back to stale provider-local copies.
4. Confirm the provider and model are still enabled in OpenCode and T3, and that `overwatch.mjs models --repo <repo> --tier <tier> --json` resolves the intended `modelSelection` without disabling providers.
5. If inheritance fails, check in order: `mcpGatewayEnabled: true` in T3 settings; duplicate MCP/plugin entries removed from OpenCode and Antigravity configs; single absolute pointer in `~/.gemini/config/skills.json`; OpenCode `permission.skill`, `permission.read`, and `permission.external_directory` allow rules; cleared `~/.t3/caches/opencode.json` and `~/.t3/caches/antigravity.json`; no duplicate or symlinked skill directories.

## Related Guides

- [CLI Tools Reference](../reference/cli-tools.md)
- [Context Architecture & Skills](../explanation/context-architecture-and-skills.md)
- [Supervise Local Coding Harnesses from a Web AI](supervise-from-web-ai.md)
