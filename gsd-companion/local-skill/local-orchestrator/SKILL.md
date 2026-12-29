---
name: local-orchestrator
description: Orchestrate local @opengsd/gsd-core sessions across T3 Code, OpenCode, and Antigravity using explicit local skill loading, Step-1 native GSD workflow loading, co-located /goal templates, global session caps, native GSD features, and truthful verification.
---

# Local Orchestrator

## 1. Explicit Activation, Co-Located `/goal ` Templates & Pre-Dispatch Length Gate

Load this local skill explicitly before spawning or editing any `/goal ` prompt (`skill("local-orchestrator")` on OpenCode; `read_file` `~/.agents/skills/local-orchestrator/SKILL.md` + `references/goal-templates.md` on Antigravity) and load `e2e-human-verifier` explicitly before live UI/E2E runs. Keeping custom local skills off the reserved `gsd-*` prefix ensures `generate-claude-md` and `/gsd-health` discover them cleanly and GSD uninstall leaves them intact.

Use the 8 reusable `/goal ` templates co-located in [`references/goal-templates.md`](references/goal-templates.md):

1. **Select the exact template:** `auto-phase`, `spec-and-discuss`, `quick-discuss`, `fast-fix`, `e2e-probe-and-triage`, `research-experiment`, `workstream-split`, or `codebase-fitment-audit`.
2. **Instantiate Line 2 only:** Start Line 1 with plain column-0 `/goal ` (zero markdown-link wrapping), replace `[SQUARE_BRACKET]` fill-ins strictly on Line 2, and keep Lines 3+ free of placeholders and inline examples.
3. **Run the Mandatory `<= 3,500`-Char Pre-Dispatch Validator:** Measure the final instantiated `/goal ` string before dispatch and confirm plain column-0 `/goal ` prefix plus length `<= 3,500` chars (`< 3,600` checked cap, strictly under the `4,000`-char dispatch ceiling). Point to on-disk specs/plans instead of pasting essays.
4. **Global Cross-Project `sessionCaps` & `modelSelection`:** Read exact `modelSelection` slugs verbatim from `.agents/local/models.json` (fallback `~/.agents/models.json`). Check `t3_thread_list` across ALL active repositories on the workstation before spawning any frontier-tier session so global `sessionCaps.maxActiveFrontierSessions: 1` holds across every repo (strictly for live E2E and visual verification; bulk-tier `"bulkVariantPolicy": "max"` default for implementation, debugging, and docs).

## 2. Step-1 Native `@opengsd/gsd-core` Workflow Loading, Native Features & 3-Tier Routing

Because mid-body `/gsd-*` text inside a column-0 `/goal ` prompt stays plain text unless loaded explicitly, **Step 1 of every `/goal ` run MUST load the native GSD workflow**:
- **OpenCode:** Invoke the `skill` tool for `gsd-<name>` and read every `@`-referenced workflow `.md` file.
- **Antigravity:** Call `read_file` on `~/.gemini/config/skills/gsd-<name>/SKILL.md` + `~/.gemini/antigravity/gsd-core/workflows/<name>.md` or call MCP `read_resource` on `gsd://workflows/<name>.md`, `gsd://commands/<name>.md`, `gsd://references/<name>.md`, or MCP `prompts/get` (note `PostToolUse` advisories are silent on Antigravity; per-runtime instruction files are `AGENTS.md` on OpenCode/Codex, `GEMINI.md` on Antigravity, `.claude/CLAUDE.md` on Claude, or `--output AGENTS.md` when sharing one root file).

Route every scope through the lightest native `@opengsd/gsd-core` workflow that enforces required rigor:

- **Tier 1 -- Major / Cross-Layer / `> 5` Files / Ambiguous Tradeoffs:** Run `/gsd-spec-phase <N>` explicitly beforehand when spec disambiguation is needed (otherwise `/gsd-plan-phase` uses `workflow.specless_probe_fallback`). Drive delivery via `/gsd-autonomous --only <N> --text` or `/gsd-progress --next --auto` (`discuss -> ui-phase -> plan -> execute -> code-review (+ --fix --auto) -> verification routing -> ui-review`, advancing on `passed`; invoke `/gsd-verify-work` explicitly when interactive UAT is needed).
- **Tier 2 -- Medium / `2-5` Files / Scoped Choices / New E2E / R&D:** Run `/gsd-quick --discuss --validate` (or `--full`) and `/gsd-quick-batch --validate` for parallel independent tasks (preserving native worktree isolation).
- **Tier 3 -- Trivial / `1-2` Files / Zero Ambiguity:** Run `/gsd-fast` with a permanent regression test wired into the primary test runner.
- **Diagnosis, Navigation & Native Reviews:** Run `/gsd-debug --diagnose`, `/gsd-forensics`, `/gsd-next`, `/gsd-progress --do` / `--forensic`, `/gsd-thread`, and native reviews (`/gsd-verify-work`, `/gsd-code-review`, `/gsd-ui-review`, `/gsd-audit-fix`, `/gsd-ship`). Use native `WINDOWS.md` (`workflow.windows_enforce`), `agent_skills` & `context` in `.planning/config.json`, `workflow.compact_content`, role-keyed `/gsd-pause-work --role <name>` / `/gsd-resume-work --role <name>` + `/gsd-autopause`, and `SUMMARY.md` `coverage:` + `uat classify-coverage`.
- **Hooks, Probing & Runtime Readiness:** Confirm Node.js `>= 24.0.0` and `@opengsd/gsd-core >= 1.26.0`, `.planning/config.json` enables `model_profile: "adaptive"`, `hooks.workflow_guard: true`, `hooks.community: true`, `workflow.text_mode: true`, `skip_discuss: false`, `ai_integration_phase: true`, `windows_enforce: true`, `compact_content: true`, `deep_verify`, `deep_verify_all_phases`, `live_dom_uat`, `ui_interaction_capture`, `code_review`, `ui_phase`, and `claude_md_assembly.mode: "link"`. Note `deep_verify`/`live_dom_uat` require `tier: "full"` (advisory `onError: "skip"`) and `ui_interaction_capture` invokes local `chrome-devtools` CLI via Bash (`CHROME_BIN`, separate from browser MCPs); treat `could_not_look` strictly as `NOT RUN`.

## 3. Thin-Coordinator Delegation, Worktree Discipline & Checklist Role Split

- **Parallel `/gsd-workstreams`, Idle Worktree Check & Lock Discipline:** Pre-create disjoint `/gsd-workstreams` (`--ws <stream>`, space-form) on default branch, fork `1` isolated worktree (`1` writer) per stream, verify target worktree is idle and settled before every dispatch, enforce `1`-writer-on-root checkout discipline, and bind ephemeral per-run test ports. Gitignore `.planning/active-workstream`; pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + `--ws <stream>`; keep root `.planning/{PROJECT.md,STATE.md,config.json}` Coordinator-owned while preserving native worktree isolation for parallel waves and `/gsd-quick-batch`.
- **Permanent Standing Checklist vs. Live State:** Treat `.planning/STATE.md`, `.planning/ROADMAP.md`, `.planning/REQUIREMENTS.md`, `.planning/HANDOFF.*.json`, and `/gsd-audit-uat` as sole live sprint/wave/blocker authority. Keep permanent operator nitpicks & standing rules inside `.agents/local/checklist.md` (`<= 16 KB` per active shard; roll to `checklist-part-2.md`; zero transient status overwrites) and maintain worktree visibility via tracked `docs/reference/standing-checklist.md` or explicit `<repo-root>/.agents/local/checklist.md` path in every worktree `/goal ` prompt.
- **Compact Subagent Summaries & 3-Tier Research:** Delegate multi-file reads (`> 2` files), heavy logs, and independent verification (`edit: deny`) to subagents returning `<= 20`-line summaries; batch read-only inspections into compound shell commands to reduce approval prompts; query `Context7` MCP (or pre-installed global `ctx7` CLI) -> official docs -> `websearch` (`DATA_<rand>_START`/`DATA_<rand>_END`).
- **Clean Commit-Message Hygiene:** Write every commit strictly as a technical Conventional Commit (`type(scope): summary`) describing only the code or doc change; omit model/provider names, session/harness IDs, internal prompt/gap IDs, operator presence notes, hostnames, private metadata, and AI `Co-Authored-By:` trailers.

## 4. Verification Correction Loops, Rotation & Zero-Zombie Hygiene

- **Verification Receipt & Correction Loop:** Require `VERIFICATION.md` (`verification.status === "passed"`), `covered_digest`, `fails_when` (`gsd-tools check verify-failure-directions <N> --raw`), `state.validate --strict` (`valid === true && scope === "complete"` on active phases; `scope === "unscoped"` is valid on fresh projects with no active phase), clean `git status --short`, and fresh `HEAD` receipts. Auto-route `gaps_found -> /gsd-plan-phase <N> --gaps -> /gsd-execute-phase <N> --gaps-only -> /gsd-audit-fix` before reporting complete; label non-local gates honestly as `EXTERNAL`.
- **Provider Health, Reactive Wakeups & Breakers:** Run provider-health preflight + `60s` backoff hysteresis before bulk fan-out; apply Provider-Blip Hysteresis (`1` clean retry after checking `orchestrator_capabilities`), 2-Fail Breaker, reactive event-driven wakeups (`>= 20m` bounded watchdogs), and `t3_queue` hygiene (`interrupt and force-send` or fresh file-disjoint session on wedged threads).
- **Rotation at `750` Items & Schedule Teardown:** Rotate proactively at `750` items (`< 900` cap), confirm successor `running`, **disable or retarget active schedules BEFORE settling**, broadcast replacement thread IDs to active peers (`0` zombie wakeups), and prune retired worktrees and merged branches.

## 5. Safety Boundary

Hold `git push`, release tags, package publishes, destructive deletes, and paid spend for explicit operator approval, and never print, log, or commit secrets, tokens, private keys, or credential-bearing URLs.
