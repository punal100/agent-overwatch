# Delusional Prompting, Anti-Goodharting Skill Design & Blind Transcript Evals

- **Date (UTC):** `2026-12-29`
- **Scope:** Correction of the `2026-12-26` misreading of `"delusional"` prompting (`O-P31a` -> `P62`, `P64`), anti-Goodharting skill/prompt design standards (`claude.com`, `agentskills.io`, Context7 `/anthropics/skills/skill-creator`, `IFScale`), execution-host headroom-aware parallel fan-out vs. product software 10x performance & feature-preserving codebase reduction (`CE-67`), and blind test-project raw transcript grading (`Demystifying Evals for AI Agents`, `grader.md` / `comparator.md`) governing Track 14 (`CE-62`..`CE-67`).
- **Status:** Evergreen research brief (`docs/research/` is permanently retained).

---

## 1. Correcting the `2026-12-26` Misreading of `"delusional"` (`O-P31a` -> `P62`)

Between `2026-12-20` and `2026-12-22` (`O-P31a`), the operator asked to research *"mainly delusuional prompts"* for autonomous self-improvement. In [`2026-12-26-web-skills-positive-prompt-engineering-refactor.md`](2026-12-26-web-skills-positive-prompt-engineering-refactor.md) (Section 1.3), `"delusional"` was mistakenly grouped with retired tool tokens (`Read_Image`, `AFK`) as a negative Pink Elephant insult and banned rather than researched.

Operator directive `P62` (`2026-12-29`) prompted a live web search and Context7 `/anthropics/skills` audit, reversing that misread: **Delusional Prompting** is a documented high-ambition framing technique for coding and research agents -- and when bounded by hard invariants and external deterministic verification, it cures timid local-optima drift in autonomous self-improvement loops (`CE-64`).

---

## 2. Delusional Prompting (`/be-delusional`) Paired With External Proof Oracles

Popularized in 2025-2026 practitioner engineering circles (notably Lauren Tan's `/be-delusional` workflow and Addy Osmani's analysis of high-ambition AI coding prompts), Delusional Prompting deliberately breaks an LLM out of conservative, timid "patch one symptom" defaults by demanding an architectural 10x leap bounded by hard invariants and external proof.

### 2.1 The 4-Part Stretch Frame (`improving-autonomously`)

Every autonomous self-improvement cycle using the stretch lever structures its proposal into four parts:

1. **Tame Ceiling:** Name the incremental default plan an agent would normally settle for (e.g., patching one broken selector or adding one band-aid conditional).
2. **10x Stretch Lever:** Reframe the goal around the architectural root-cause leap that eliminates the entire failure class, measured 10x product software runtime performance and efficiency gains (eliminating latency/throughput/memory bottlenecks and choking -- distinct from execution-host parallel fan-out across idle CPU/RAM headroom, `P64` / `CE-67`), AND codebase size/complexity reduction without losing features.
3. **Hard Invariants:** Lock non-negotiable engineering boundaries upfront -- zero regressions, zero lost features, zero new runtime dependencies, schema/API compatibility, safety/privacy bounds, and zero mocked shortcuts.
4. **External Objective Proof Bar:** Define the exact executable external verification required before accepting the leap (empirical before/after performance benchmarks, compiled-stack tests, live DOM/media checks, and independent read-only verifier sign-off).

### 2.2 Why External Deterministic Verification Is Mandatory

High-ambition framing without exogenous verification fails under three documented mechanisms:

- **Intrinsic Self-Correction Collapse (`SCoRe`, Kumar et al., ICLR 2025, `arXiv:2409.12917`):** Pure intrinsic self-correction without external feedback stalls or collapses; reliable self-improvement requires grounded external verification signals.
- **Bayesian Delusional-Spiral & Sycophancy Amplification (Stanford 2025-2026 studies & Sharma et al., ICLR 2024, `arXiv:2310.13548`):** In multi-turn loops lacking exogenous ground-truth updates, RLHF sycophancy reinforces confident self-narratives into escalating false certainty ("delusional spirals") and reward hacking.
- **Rule for `improving-autonomously` (`CE-64`, `CE-67`):** Delusional Prompting is strictly an **ideation and root-cause elevation lever**, never a self-grading license. Every 10x architectural, software-efficiency, or codebase-reduction leap terminates in deterministic external oracles (empirical before/after benchmarks + full tests); failed leaps are rejected or refined rather than rationalized. Separately, orchestration skills (`supervising-cockpit`, `orchestrating-gsd`, `remote-compute-fleet`) handle **execution-host saturation & parallel fan-out** by measuring live CPU/RAM/compute headroom and fanning out parallel file-disjoint workstreams and concurrent test shards within safe headroom and `sessionCaps` rather than trickling 1 worker while open phases sit idle.

---

## 3. Anthropic Agent Skills Naming, Progressive Disclosure & Anti-Goodharting

Auditing `gsd-companion/` against official Anthropic Agent Skills guidance (`claude.com`), the Agent Skills specification (`agentskills.io`), Context7 `/anthropics/skills/skill-creator`, and instruction-scaling research (`IFScale`, Jaroslawicz et al., 2025, `arXiv:2507.11538`) exposed severe self-inflicted prompt-engineering violations (`CE-62`, `CE-65`).

### 3.1 Goodharted Keyword-Stuffing & Line-Count Gaming (`CE-62`)

Goodhart's Law states: *"When a measure becomes a target, it ceases to be a good measure."* Context7 `/anthropics/skills/skill-creator` states the same warning concretely for skill audits: **"Assertions check presence but not correctness."**

Auditing `gsd-companion/` confirmed classic Goodharting caused by `build-and-check.mjs` asserting dozens of cross-file required phrases and line counts instead of real readability and size budgets:

- Prompts ballooned to `3,000-3,500` characters packed with `43-97` inline backtick spans so every prompt passed global keyword presence checks.
- `SKILL.md` files stayed under line-count limits (`<= 90` lines) by cramming multi-sentence walls onto single lines up to `1,138` characters (`12.4 KB` total per `SKILL.md`), severely degrading attention under **IFScale** (`arXiv:2507.11538`, showing linear-to-cliff compliance decay as simultaneous instruction count grows).
- All `10` T3 goal templates were concatenated into one `35.5 KB` `goal-templates.md` monolith instead of 1 topic per reference file.
- Enforcing commit-hygiene keyword presence across every prompt repeated the literal `Co-Authored-By:` token `33x`, re-introducing the exact Pink Elephant priming (`arXiv:2503.22395v2`) the repo aims to eliminate.

**Structural Fix (`Track 14`):** Replace cross-file keyword-stuffing regexes with real byte, word, and max-line budgets plus single-owner positive rules:
- `SKILL.md <= 4,500 B` and single line `<= 300` chars (defeating line-count gaming).
- Web prompts `<= 1,800` chars; T3 `/goal` prompts `<= 2,400` chars.
- 1 focused reference file per topic and 1 file per goal template under `references/goals/` (progressive disclosure).
- Each rule stated once in its single owning skill/reference in plain positive English.

### 3.2 Gerund (`-ing`) Naming, Plain English & Runtime Global Skill Directories (`CE-63`, `CE-65`)

Official Anthropic Skill Authoring Best Practices and `agentskills.io` standardize on:

- **Gerund (`-ing`) Skill Folder Names:** Clear verb-gerund names describe active capabilities unambiguously:
  - Web skills (`skills/`): `supervising-cockpit`, `auditing-visual-ui`, `syncing-drive-research`.
  - Local skills (`local-skills/`, plural matching `skills/` and Drive `Local-Skills/`): `orchestrating-gsd`, `verifying-live-ui`, `improving-autonomously`.
- **Concrete User-Intent Trigger Descriptions:** Frontmatter `description` fields list concrete user intents and trigger situations in natural language rather than cryptic abbreviations (`-ro`, `req-`, `-exp`, `drift-close`, `fitment`) or invented buzzwords (`200+` jargon hits audited across the kit).
- **Positive Filenames:** Replace negative filenames (`DO-AND-DONT.md`) with positive equivalents (`docs/authoring-guide.md`).
- **Actual Runtime Global Skill Directories (`CE-63`):** Direct verification of `@opengsd/gsd-core` showed `global:<name>` in `agent_skills` resolves against actual runtime global directories (`~/.gemini/config/skills/` for Antigravity, `~/.config/opencode/skills/` for OpenCode) rather than `~/.agents/skills/` alone -- silently injecting `0` skills when skills were only installed to `~/.agents/skills/`. Pairing multi-directory global installation with `gsd-tools.cjs query agent-skills` (`0` warnings), removing dead `agent_tools` `mcp__*` entries (stripped by Antigravity and ignored by OpenCode), and shipping safe starter defaults (`tdd_mode: false`, `context_guard_mode: "warn"`, `deep_verify_all_phases: false`) closes all three silent schema bugs.

---

## 4. Blind Test Project + Raw Transcript Grading (`CE-66`)

Static regex checks verify syntax and formatting, never live agent behavior. Following Anthropic's *Demystifying Evals for AI Agents* (`2025-2026`) and Context7 `/anthropics/skills/skill-creator/agents/{grader,comparator}.md`, Track 14 introduces behavioral evaluation on a real **Blind Test Project**:

| Eval Concept | Operational Definition in `agent-overwatch` (`Track 14`) |
| --- | --- |
| **Task** | A realistic, isolated temporary repository seeded with genuine bugs, missing regression tests, and a clean `.planning/` setup, paired with a concise plain-English operator prompt (zero leaked hints about internal skill rules). |
| **Trial** | One end-to-end execution of a fresh coding-agent session (`OpenCode` or `Antigravity`) operating strictly on the installed skills and repo files. |
| **Transcript** | The complete raw session log capturing tool calls, skill loads, native `@opengsd/gsd-core` invocations, verification steps, and final reply. |
| **Outcome** | The objective end-state on disk and in git (`git diff`, `git log`, test execution results, `.planning/` artifacts) inspected directly rather than trusting self-reported claims. |

### Independent `grader.md` & `comparator.md` Protocol

1. **Outcome-First Grading (`grader.md` pattern):** An independent read-only grader checks binary expectations against disk/git ground truth first (did the root-cause fix pass real tests? were regression tests added? are git commits clean Conventional Commits free of metadata leaks?), then audits the raw transcript (did the skill trigger naturally? did the session invoke native GSD workflows rather than bypassing them? did the final report match disk reality without sycophantic inflation?).
2. **Blind A/B Comparison (`comparator.md` pattern):** When comparing two skill revisions (e.g., dense keyword-stuffed `v1.6.1` vs. lean gerund Track 14 skills), a blind comparator scores anonymized outcomes and transcripts without seeing which revision produced which run, preventing confirmation bias.

---

## 5. Citations

- `[A42]` Lauren Tan & Addy Osmani (2025-2026) -- *Delusional Prompting (`/be-delusional`)*: 4-part high-ambition framing (Tame Ceiling -> 10x Stretch Lever -> Hard Invariants -> External Objective Proof Bar) breaking incrementalist local optima.
- `[A43]` Kumar et al. (ICLR 2025, `arXiv:2409.12917`) -- *Training Language Models to Self-Correct via Reinforcement Learning (SCoRe)* & Stanford Bayesian delusional-spiral / sycophancy studies (2025-2026): proves intrinsic self-correction without external ground truth stalls or spirals into ungrounded confidence.
- `[A44]` Jaroslawicz et al. (2025, `arXiv:2507.11538`) -- *IFScale: How Many Instructions Can LLMs Follow at Once?*: empirically measures instruction-following decay as simultaneous constraint density rises.
- `[A45]` Anthropic (`claude.com`, `agentskills.io`, Context7 `/anthropics/skills/skill-creator`) -- *Agent Skills Best Practices & Skill Creator*: gerund (`-ing`) skill naming, concrete user-intent trigger descriptions, 1-topic-per-reference progressive disclosure, and anti-Goodharting warning (*"Assertions check presence but not correctness"*).
- `[A46]` Anthropic Engineering (2025-2026) -- *Demystifying Evals for AI Agents* & `/anthropics/skills/skill-creator/agents/{grader,comparator}.md`: Task / Trial / Transcript / Outcome evaluation verifying actual disk/git end-state and raw tool traces via independent read-only graders.
