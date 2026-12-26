# **Agent Overwatch v1.3.0 — Generic Multi-Role Swarm & Verification Architecture (Research Brief)**

Target Release: agent-overwatch v1.3.0 \| Reference Benchmark: open-gsd/gsd-core prompt-engineering patterns

# **1\. Executive Summary & Design Invariant**

The core objective of Agent Overwatch v1.3.0 is to bake recurring high-rigor engineering directives—external literature research, web search, Context7 documentation parsing, upstream RFC alignment, issue and forum post-mortem cross-checking, plan synthesis, independent verification, adversarial auditing, codebase tightening, end-user UI/UX critique, and a strict baseline floor of four concurrent internal subagent swarms—directly into both Plane 1 (Web Orchestrator skills) and Plane 2 (Harness skills and role cards).

This architecture prevents the single-session "tunnel vision" failure mode by enforcing clean role specializations, strict write boundaries, and adversarial validation loops.

## **Strict Two-Layer Portability Invariant**

To guarantee absolute neutrality and long-term maintainability across arbitrary technology stacks:

* **Layer 1 (Generic Base Skills & Upstream Templates):** 100% stack-, domain-, language-, and hardware-agnostic. Contains zero hardcoded assumptions regarding specific graphics engines, graphical user interfaces, target operating systems, or proprietary cloud runtimes. Layer 1 defines process governance, epistemic stances, minimum evidence standards, swarm communication topologies, single-writer worktree isolation primitives, and verifiable stop conditions.
* **Layer 2 (Project-Local Specialization — Opt-In on Import):** Lives strictly inside the target repository via `.agent-harness.json`, project-level `AGENTS.md`, and optional role overrides in `.agent/overlays/<role>.md`. Upgrades to upstream Layer 1 base skills pull cleanly via template inheritance without overwriting project-specific constraints, tool paths, or specialized domain guidelines.

# **2\. Generic Multi-Role Session Blueprint (Min 4 Floor, Scales to 6-7+)**

Agent Overwatch enforces a minimum concurrency floor of four active sessions, expanding to six or seven slots depending on pipeline phase and workload requirements.

## **1\. Main Coordinator & Architect (Write Lease: Gated Architecture & Manifests)**

* **Write Boundary:** Owns project execution plans, wave decomposition manifests, merge order sequencing, and disjoint worktree lease allocation. Prohibited from inline application patch implementation.
* **Internal Swarm Protocol:** Dispatches parallel, read-only `@explore` subagents to index code topology, track interface call sites, and calculate dependency paths before committing execution graphs.

## **2\. Isolated Worktree Implementer(s) (Write Lease: Disjoint Git Worktree)**

* **Write Boundary:** Strictly capped at `<= 1` writer per unique git worktree. Owns code changes strictly within the assigned functional boundary governed by `AGENTS.md` invariants.
* **Internal Swarm Protocol:** Pairs local scoped changes with internal `@explore` subagents and a continuous, localized incremental test runner to preserve rapid feedback loops.

## **3\. External Researcher & Standards Scout (Read-Only)**

* **Write Boundary:** Read-only. Strictly prohibited from editing codebase files.
* **Internal Swarm Protocol:** Deploys a three-way parallel search and analysis fan-out:
  * *Track A:* Official vendor documentation and Context7 indexing.
  * *Track B:* Academic literature, RFC specifications, and design patterns.
  * *Track C:* Public GitHub issue trackers, forum discussions, and operational post-mortems.
* **Evidence Standard:** Emits structured briefs tagged with confidence tiers:
  * `Tier 1 HIGH`: Verified directly via official canonical documentation or reproducible upstream test suites.
  * `Tier 2 MEDIUM`: Supported by verified secondary literature, authoritative blogs, or consensus discussions.
  * `Tier 3 LOW`: Anecdotal community workarounds, unverified issue threads, or heuristic estimations.

## **4\. Adversarial Skeptic & Auditor (Read-Only)**

* **Write Boundary:** Read-only. Evaluates raw git diffs completely unanchored by the implementer's narrative, evaluating solely against verbatim requirements in `operator-words.md` and repository guidelines in `AGENTS.md`.
* **Internal Swarm Protocol:** Employs a three-way adversarial subagent fan-out:
  * *Subagent Alpha (Spec Fidelity):* Flags drift, missed edge criteria, and scope creep.
  * *Subagent Beta (Adversarial Diff Hunter):* Audits concurrency hazards, resource leaks, edge inputs, and unhandled failure branches.
  * *Subagent Gamma (Simplification & Tightening):* Flags dead branches, architectural bloat, duplicate abstractions, and over-engineering.
* **Verdict Schema:** Emits ranked `P0/P1/P2` findings culminating in an authoritative verdict: `PASS`, `TIGHTEN`, or `BLOCK`.

## **5\. Independent Verifier (Read-Only)**

* **Write Boundary:** Read-only relative to the production codebase; isolated test execution container. Completely decoupled from the implementer.
* **Internal Swarm Protocol:** Orchestrates test execution via parallel task slices covering full end-to-end builds, deterministic unit and integration suites, negative and stress fixtures, static type analysis, privacy/secret scans, and documentation generation.
* **Evidence Standard:** Captures raw terminal outputs, deterministic process exit codes, and diffs against pre-existing operational baselines.

## **6\. End-User Experience & Interface Critic (Read-Only)**

* **Write Boundary:** Read-only. Exercises the fully realized runtime artifact strictly from the perspective of an uncompromising first-time operator.
* **Internal Swarm Protocol:** Adapts validation strategy directly from Layer 2 project overlays:
  * *GUI / Web Applications:* Screen capture, layout sanity checks, and multi-step flow verification.
  * *Command-Line Tools (CLIs):* Ergonomics inspection, argument validation, human-readable stdout/stderr fidelity, and help screen utility.
  * *Libraries / Microservices:* API ergonomics, developer onboarding flow, error message readability, and quickstart documentation accuracy.
* **Verdict Schema:** Triages defects strictly into *Broken Flows* (blocking defects), *Severe UX Anti-Patterns* (confusing/obstructive behavior), and *Polish* (non-blocking enhancements).

## **7\. Optional Project-Defined Specialist Slot(s) (0..N, Opt-In)**

* **Write Boundary:** Configured per overlay (typically read-only or sandboxed harness changes). Disabled by default.
* **Execution Pattern:** Follows a generic cyclic workflow: `Measure -> Diagnose -> Tighten -> Prove No Regression`.
* **Domain Specializations:** Dedicated passes for latency profiling, memory leak tracking, security posture assessments, accessibility (a11y) audits, database transactional integrity, or target-hardware acceleration.

# **3\. Clean Division: Web Orchestrator Skills vs. Harness Skills**

| Analysis Axis | Plane 1: Web Orchestrator Skills (Coordination & Topology) | Plane 2: Harness Skills & Role Cards (Execution & Verification) |
| :---- | :---- | :---- |
| **Research & Cross-Check** | Deploys web search queries, aggregates multi-source findings, coordinates macro-direction, and synthesizes external discoveries into global plan trees. | Runs the dedicated Standards Scout role; parses local technical references, Context7 indexes, and internal repository structures via localized toolkits. |
| **Fleet Sizing (Min 4+ Floor)** | Manages fleet scheduling, scales active role allocations (4 to 7+), assigns worktree boundaries, and orchestrates stage gates between waves. | Implements concrete execution inside assigned slots; runs internal subagent fan-outs (`@explore`, test slices) within per-session limits. |
| **Skepticism & Auditing** | Evaluates phase-level milestone gates; halts orchestrations if verification consensus fails or unaddressed drift is detected. | Operates the blind Adversarial Skeptic; audits raw diffs against `operator-words.md` and generates structured `P0/P1/P2` blocking verdicts. |
| **Visual / End-User Critique** | Tracks high-level persona acceptance criteria; incorporates end-user sign-off milestones into global release manifests. | Mounts runtime artifacts; tests flows against project overlays (headless visual screenshots, CLI ergonomics runs, or API ergonomics reviews). |
| **Context Hygiene & Rotation** | Monitors global token consumption and task duration across all pods; triggers orderly role re-anchoring when budgets are exceeded. | Enforces strict token rotation triggers: **YELLOW** at `>= 180K tokens`, **RED** at `>= 220K tokens`, or **1.5–3 hours wall-clock** elapsed time. |

# **4\. Prompt-Engineering Contracts (Generic GSD Patterns)**

## **Role Isolation Over Mega-Prompts**

Base repository configurations (`AGENTS.md`, developer workspace prompts) must remain strictly mechanical, standardizing system paths, basic environment assumptions, and shell wrappers. Complex cognitive mindsets, adversarial postures, and critique guidelines are decoupled entirely into modular, isolated role cards loaded dynamically per session slot.

## **The 5-Block Role Card Contract**

Every role card adheres to five mandatory structural blocks:

* `<role_and_stance>`: Declares the foundational mindset, professional bias, epistemic assumptions, and behavioral goals of the agent.
* `<hard_boundaries>`: Explicit statements detailing permitted and prohibited operations (e.g., explicit read-only boundaries, single-writer worktree paths, network allowances).
* `<subagent_swarm_protocol>`: Formal parameters governing internal parallelization, subagent fan-out limits, delegation targets, and thread joining conditions.
* `<evidence_standard>`: Quantifiable requirements for evidence generation, distinguishing acceptable validation proofs from speculation.
* `<verdict_schema>`: The required machine-parsable grammar for terminal outputs, specifying accepted status tags, finding classifications, and exit signals.

## **Blind, Anti-Anchoring Review Pipelines**

To counteract model acquiescence bias, validation agents must never receive the implementer's narrative summary or internal reasoning trail.

* The Adversarial Skeptic and Independent Verifier are provisioned solely with:
  1. The verbatim, unmodified operator requirements (`operator-words.md`).
  2. The raw git patch (`git diff main...HEAD`).
  3. Direct, raw output strings, screenshot buffers, and process return codes.
* This ensures verification is anchored exclusively in observable behavioral deltas rather than optimistic rationalizations.

## **Abstract Role Model Profiles**

To keep repository configurations independent of external model vendor namespaces, configuration manifests define logical execution tiers mapped via `.agent-harness.json`:

* `role_models.coordinator`: Standard architectural planning tier.
* `role_models.implementer`: Code-generation and refactoring tier.
* `role_models.skeptic`: High-reasoning adversarial audit tier.
* `role_models.scout`: High-context informational retrieval tier.
* `role_models.verifier`: High-reliability command dispatch and parsing tier.

Target infrastructure translates these logical keys into environment-specific model endpoints through local, untracked runtime configurations.

# **5\. Production Guardrails (Preventing Parallelism Failure Modes)**

## **Asymmetric Read/Write Scaling**

Scale read-only sessions aggressively. Research, code reconnaissance, adversarial auditing, and end-user critiques can expand to arbitrary parallel pools. Conversely, write access is strictly constrained: write permissions require an isolated git worktree lease, with an invariant cap of `<= 1` writer per worktree to eliminate merge conflicts, filesystem thrashing, and cross-session regressions.

## **Mandatory Convergence & Stop Condition**

Following the completion of functional implementation waves, active session slots are reassigned into a bounded Hardening and Tightening pass.

```
[ Implementer Finished ]
           │
           ▼
[ Hardening & Tightening Pass ] ◄──┐
           │                       │
           ▼                       │ Non-Zero P0/P1
[ Skeptic + Verifier Audit ]       │
           │                       │
     Zero P0/P1? ──────────────────┘
           │
      Yes (Round 1)
           │
           ▼
[ Re-Verify Clean Slate ]
           │
      Zero P0/P1? ──► [ Clean Pipeline Wind-Down ]
```

The wind-down protocol triggers only when two consecutive audit rounds from both the Adversarial Skeptic and the Independent Verifier conclude with zero `P0` (critical blocker) and zero `P1` (functional regression/omission) findings.

## **Subagent Contention Cap**

While read-only exploration and external search subagents may scale up to the orchestrator's concurrency limit, resource-intensive operations must be throttled. Heavy compute processes—such as complete test suite invocations, browser-driven UI automation sessions, and native build compilations—are bound by a concurrency cap:

`max_heavy_runners in [1, 2]`

This cap prevents container OOM events, filesystem lock contention, and process starvations on developer workstations.

## **Release Sequencing**

To ensure stability across the development lifecycle, enhancements are deployed across two sequential release milestones:

* **v1.2.0 (Mechanical Infrastructure Baseline):**
  * Stabilize core operational scripts (`overwatch.mjs`, `opencode-ctl.mjs`, `drive-code-sync.mjs`, `privacy-scan.mjs`).
  * Ship the P0 test harness fix targeting `tests/tools.test.mjs:856`.
  * Implement the P1 transient-permission dwell check in authorization paths.
  * Ensure zero structural flakiness across foundational CLI utilities.
* **v1.3.0 (Multi-Role Swarm Architecture):**
  * Land Plane 1 and Plane 2 skill updates following verification of v1.2.0 stability.
  * Introduce the generic 4-to-7 role floor topologies and role card contracts.
  * Roll out unanchored validation loops and the automated hardening stop condition.
