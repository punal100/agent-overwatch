# Context Architecture, Skills & Deterministic Tooling

Always-on repository instructions are the most expensive and least reliable place to store operating knowledge. Every turn pays for them before the agent reads a file, while the details that actually govern a task are usually needed only on the rare turns that touch that task. This document explains the research and design principles behind Agent Overwatch's slim `AGENTS.md` templates, single-hop progressive-disclosure skills, cross-layer precedence rules, living-doc archiving, and deterministic local model-tier resolution.

## Why Always-On Context Rots

Two 2026 empirical studies quantify the cost of unbounded always-on context. The UFMG / SCAM 2026 study of 100 popular open-source repositories (`arXiv:2606.15828v5`) identified six `AGENTS.md` configuration smells and found 91% of repositories affected by at least one:

- **Lint Leakage (62%):** repeating rules that linters, hooks, or deterministic CLIs already enforce as prose instructions, where probabilistic language models are weaker than executable checks.
- **Context Bloat (42%):** configuration files at or above 200 lines bury critical invariants under over-specified behavior; line growth is structural debt.
- **Skill Leakage (35%):** rare, role-specific workflows embedded in always-on files instead of on-demand skills, so every session pays for workflows it may never use.
- **Conflicting Instructions (28%):** contradictory stale and current rules force the model to choose arbitrarily; resolving to one canonical source of truth per rule is the only safe repair.
- **Init Fossilization (24%):** stale setup and legacy sections accumulate below updated blocks as a repository evolves.
- **Blind References (16%):** unannotated paths are ignored by agents, so every pointer needs one line describing what it contains and when to load it.

The same study found that Skill Leakage and Conflicting Instructions together predict Context Bloat with 83% confidence (lift 1.81). The ETH Zurich study (`arXiv:2602.11988`) independently showed that always-on repository context files raise inference cost by 20-23% (`p < 0.001`) and that verbose context files reduce task solve rates by roughly 3% through an anchoring effect. Its practical target is a root `AGENTS.md` of `<= 80-120` lines and roughly 3-4 KB holding only non-discoverable operational facts.

## Single-Hop Progressive Disclosure

Progressive disclosure replaces one large instruction wall with a small, deterministic routing surface. The 3-tier loading pattern described by Chroma Research (2025), Liu et al. in TACL, `arXiv:2606.29718`, `arXiv:2607.17598`, the `agentskills.io` specification, and Anthropic's Skill Authoring Best Practices is:

1. **Hot head:** a short name and description loaded up front (roughly 50-100 tokens per skill) so the agent knows the skill exists.
2. **Cold body:** a lean `SKILL.md` loaded only when its trigger matches the current task.
3. **Deep reference:** at most one level of `references/*.md` files, each annotated with what it contains and when to load it.

Strict one-hop depth matters because second routing hops degrade accuracy: an agent should be able to go from the always-on pointer table to one owning skill or one reference without chained guesswork. The templates in `harness/templates/AGENTS.md` and `AGENTS.t3.md` therefore cap at `<= 100` lines and carry an annotated 1-hop pointer table to the five canonical T3 role skills (`overwatch-orchestrator`, `overwatch-worker`, `overwatch-verifier`, `overwatch-cron-sweep`, `overwatch-drive-ship`) plus the per-project `repo-guardrails` and optional `repo-ui-audit` skills. Detailed checklists, recovery matrices, and provider guidance live in those bundled skills rather than in every session's startup context.

The token economics are measurable. On-demand skill loading costs roughly 53 tokens per turn for the skill surface when a skill is active, compared with 944+ tokens per turn for always-on rule blocks; observed bloated downstream startup stacks ranged from about 19K to 42.6K tokens per turn. A 4 KB `AGENTS.md` with single-hop skill pointers keeps the turn-1 payload small while preserving access to the full operational detail through one deterministic hop.

## Cross-Layer Precedence and a Single Source of Truth

Modern multi-harness setups combine harness defaults, global skills, project skills, and repository instructions, which creates cross-layer conflicts when each layer can state rules independently. The October 2026 `pingdotgg/t3code#26653` issue, the Autumn Engineering Blog (Sep 2026), and `arXiv:2606.20512` converge on the same rule: state explicit instruction precedence and maintain one canonical single source of truth per rule. Agent Overwatch resolves this with an explicit precedence chain in its templates: `docs/reference/requirements/operator-words.md` outranks project `AGENTS.md` and `<repo>/.agents/skills/`, which outrank global `~/.agents/skills/`, which outrank generic harness defaults. Derived views are compiled or synced from the canonical skill root instead of hand-maintained as drifting copies in provider-specific folders.

Cross-surface duplication is the practical symptom of missing ownership. Rules such as `SESSION_COMPACTED`, `STALE_QUEUE_CALLBACKS`, and scheduled-wakeup checklist fields previously appeared dozens of times across templates, prompts, workflows, and docs. Consolidating each rule into one owning skill or reference and reducing templates to pointers removes contradictory restatements and makes updates atomic. Quarantining legacy pre-T3 inbox and direct-daemon playbooks into a clearly labeled non-T3 reference keeps active T3 surfaces free of instructions that conflict with native T3 threads and schedules.

## Living Docs and Auto-Archiving

Living progress documents tend to grow without bound because every completed item is appended as narrative history. Downstream audits observed multi-kilobyte `TODO.md` and `GOAL.md` files where only a small fraction of the content was still open. The anti-bloat design treats `_handoff/HANDOFF.md`, `TODO.md`, `GOAL.md`, and the raw `.md` Drive `INDEX.md` (with mandatory `docs/`) as a strict `<=1-page pointer map` (current state, active topology, and links) and routes growing history into small single-purpose documents under `docs/releases/`, `docs/decisions/`, `research/<topic>/`, or `results/YYYY-MM-DD-<label>/`. Deterministic guards (`audit.maxLivingDocBytes`, `audit.livingDocs`) warn by default and fail under `--strict` when a living document crosses its byte ceiling; safe archiving moves completed sections into `docs/progress/archive/` while preserving the active pointer map. The same hysteresis pattern applies to `docs/reference/requirements/operator-words.md`, which stays under its 15 KiB active cap by moving older completed entries verbatim into archives.

## Deterministic Model-Tier Resolution vs. Provider Disabling

Personal provider and model identifiers belong in untracked local configuration, not in tracked repository files. Keeping them out of tracked files creates a different failure mode after session rotation: a fresh orchestrator sees only the generic catalog from `orchestrator_capabilities`, which may contain many similar entries across enabled providers, and guesses the wrong provider or variant. Disabling OpenCode providers is not a valid remedy because users legitimately keep multiple providers enabled, a single router provider can expose many variants of one model family, and provider configuration is independent of the skill and MCP recommendations.

Agent Overwatch solves the routing problem with deterministic local tools instead. `overwatch.mjs models --repo . --tier <tier> --json` resolves `{ instanceId, model, options }` from untracked local sources in precedence order: `<repo>/.agent-harness.local.json`, the machine-global config (`~/.config/agent-overwatch/local.json`), and T3 user settings (`~/.t3/userdata/settings.json`). If no tier mapping exists it fails closed with `MODEL_TIER_UNRESOLVED` and exact setup remediation rather than guessing. `overwatch.mjs models --verify` reuses the normalized model matcher to detect drift (`MODEL_TIER_MISMATCH`), and `--redact` / `--redact-paths` keep shared summaries privacy-safe. `orchestrator_capabilities` is used only as a reachability check before dispatch, not as a selection heuristic. `doctor --strict` rejects tracked or unignored `.agent-harness.local.json` (`LOCAL_CONFIG_TRACKED`), and `drive-code-sync.mjs` excludes local override files from Drive mirrors.

## Design Consequences

These principles change the shape of the repository's operational surfaces rather than adding another layer of prose. Root templates stay `<= 100` lines and carry only precedence, deterministic commands, non-discoverable invariants, and annotated skill pointers. The generated `overwatch.mjs prompt` templates shrink from multi-kilobyte rule walls to compact skill-invoking task deltas while keeping `web-instructions` and `web-handoff` byte-for-byte aligned with their workflow templates. Mega-reference docs split into per-domain references behind a slim annotated index, and every new document is indexed in its Diataxis quadrant. The result is lower token cost per turn, fewer contradictory instructions, deterministic model and audit behavior, and one canonical place to update each rule.
