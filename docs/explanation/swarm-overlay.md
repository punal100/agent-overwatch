# Generic Base + Opt-in Swarm Overlay

`agent-overwatch` separates **always-on governance** from **optional scale**. The base keeps every session safe, reviewable, and reversible. The overlay adds parallel execution only when a repository explicitly opts in, and it scales to demand instead of a hardcoded lane count.

## Generic Base (Always On)

The base is the contract every session honors, with or without the overlay:

- **Verbatim operator words (Rank 1):** every genuine human directive is recorded before edits, never paraphrased or replaced by an AI summary. `record-prompt.mjs` rejects AI-packet boilerplate and archives oldest entries verbatim at the byte ceiling.
- **Single writer per worktree:** one implementation writer at a time per working tree. Read-only scouts may run in parallel; isolated `git worktree` checkouts are the only way to run multiple writers.
- **Read-only scouts:** exploration, research, and evidence gathering never edit files. Scouts return bounded findings, not patches.
- **Verifier gate:** an adversarial, `edit: deny` verifier checks the diff, requirements, and test output before a step is marked `review` or `done`. Self-reported `RESULT.md` is evidence, not proof.
- **Fail-closed security and privacy:** credential reads, destructive Git, traversal, and out-of-repo writes are denied by default; the tracked-tree privacy scan flags paths, identities, hostnames, cloud IDs, and secret-shaped tokens.
- **Thin Coordinator and checked rotation:** the main session delegates multi-file exploration and noisy build loops, then rotates at a clean commit boundary with an inspectable `_handoff/HANDOFF.md` instead of an opaque compaction summary.

These invariants are defined in [`context-engineering.md`](context-engineering.md), [`../../AGENTS.md`](../../AGENTS.md), and the canonical [`explorer`](../../harness/agents/explorer.md) and [`verifier`](../../harness/agents/verifier.md) role specs.

## Opt-in Swarm Overlay

The overlay is inert until `.agent-harness.json` sets `swarmEnabled: true`. Its purpose is to scale the base to the work that actually exists, without inventing a fixed fleet size:

| Key | Default | Meaning |
| --- | --- | --- |
| `swarmEnabled` | `false` | Master switch. Every other swarm key is inert while false. |
| `swarmConcurrencyMode` | `"demand"` | Scale from independent demand plus live telemetry. A fixed fleet size is a policy choice, not the default. |
| `swarmMinConcurrentSessions` | `null` | Optional numeric floor. `null` means no fixed floor; the minimum is the roster the current demand needs (one coordinator plus whatever the task requires). |
| `swarmMaxConcurrentSessions` | `null` | Optional numeric ceiling. `null` means no fixed ceiling; demand, pressure, and provider limits throttle the plan. |
| `swarmRoles` | role list | Coordinator, implementer, scout, and verifier definitions, with optional per-role concurrency limits. |
| `swarmInteractiveOnlyProviders` | `["antigravity"]` | Providers that may never take an automated batch, scout, or verifier lane. |
| `swarmRequireVerifier` | `true` | Refuse a plan with no verifier lane when true. |

The full key table, including validation, lives in [`../reference/configuration.md`](../reference/configuration.md).

### Demand and telemetry-driven scaling

Concurrency is derived, not declared. The planner counts:

1. **Independent task lanes** - one implementer per task that can proceed in its own worktree without touching another lane's files.
2. **Feature-completion audits** - one read-only scout per completed feature area whose acceptance evidence is not yet independently checked.
3. **End-of-turn verification and research bursts** - verifier lanes and read-only scouts needed to close the diff, test, and source-verification gaps before a handoff.

It is throttled by:

- **Live machine pressure** from `t3_environment_read`: `none` allows the full demand-driven plan; `elevated` holds new implementer, scout, and verifier lanes while the coordinator continues; `severe` pauses every lane, including the coordinator, until pressure drops or the run hands off. The roster itself is unchanged in both cases.
- **Provider rate limits** and per-provider concurrency constraints.
- **An optional numeric operator cap** (`swarmMinConcurrentSessions` / `swarmMaxConcurrentSessions` or `swarm-plan.mjs --max-sessions`). A number here is a deliberate policy bound, not an implicit default or a claim about physics.

`swarm-plan.mjs --phase <active|feature-complete|turn-end>` selects the demand profile, and `--pressure <none|elevated|severe>` tells the planner what the live telemetry reports. The same pressure value must come from `t3_environment_read`, not from a guess.

## Role Specialization

| Role | Writes | Isolation | Demand rule | Output contract |
| --- | --- | --- | --- | --- |
| **Coordinator** | Integration commits only | Its own checkout or the root when explicitly chosen | Exactly one per swarm; never parallelized | Roster, assignment, merge order, gate evidence, `_handoff/HANDOFF.md` |
| **Worktree Implementer** | Yes, one lane per worktree | `workspaceStrategy: { type: "worktree", ... }` | One lane per independent task; no lane shares a working tree | Single-concern slice, tests, PR or patch, `<= 15` bullets |
| **Read-Only Scout** | No | Read-only session; no worktree writes | One per independent question or audit area; scales with open evidence gaps | Ranked findings with file/line anchors and confidence |
| **Verifier** | No | Reads diffs and test output; `edit: deny` | At least one, always last; add lanes only for independent verification surfaces | Pass/fail per requirement, reproduction steps, residual risk |

The planner assigns exactly one coordinator, creates an implementer lane only for independently deliverable work, adds scouts for each unresolved evidence question, and appends the verifier gate. It never invents work to fill a lane quota.

## Worktree Isolation

Every implementer lane carries a T3 `workspaceStrategy`:

```text
{ type: "worktree", baseRef: "origin/main", branch: "feat/<slice>", startFromOrigin: true }
```

- **Commit first.** T3 does not copy uncommitted edits or new files into a new worktree. A dirty tree loses that work; the launcher fails closed with `UNCLEAN_WORKTREE` unless the operator explicitly accepts the risk.
- **One branch per lane.** `startFromOrigin: true` starts independent work from the remote default; unpublished or stacked work uses the local base with `startFromOrigin: false`.
- **`existing_worktree` is deliberate.** Bind a path only when the operator intends to reuse that checkout; never silently bind a lane to another writer's tree.
- **There is no `t3_worktree_create`.** Worktrees are created by `t3_thread_launch` (or the thread-bound `t3_worktree_handoff`, which moves the current thread). See [`t3-code-agent`](../../orchestrator/skills/t3-code-agent/SKILL.md).

## ToS Routing Matrix

| Work | Automated lanes | Allowed | Forbidden |
| --- | --- | --- | --- |
| Implementers, scouts, verifiers | Yes | OpenCode and other API-backed providers, subject to that provider's ToS | Antigravity |
| Interactive UI validation or human judgment | No | Antigravity, one human-driven thread at a time | Automated fan-out, batch `/goal`, or multi-conversation launch |
| Coordinator | Yes (one) | A T3 thread on an allowed provider | Antigravity as an automated coordinator |
| Cross-provider messaging | Yes | T3 thread messaging between allowed providers | Using a provider as a worker outside its ToS |

`swarmInteractiveOnlyProviders` is enforced at config load and again in the planner. A plan that assigns Antigravity to an implementer, scout, or verifier lane, or gives it `maxConcurrent > 1`, fails closed with `SWARM_TOS_VIOLATION` (exit `2`) instead of silently substituting another harness. Antigravity remains interactive and single-user; in-session self-rotation is its only rotation mechanism.

## Read-Only Scout Enforcement

T3 does not provide a per-thread filesystem sandbox. A read-only scout is therefore enforced by two layers:

1. **Prompt contract:** the scout is told to read and report only, with no edits, no staging, and no commits.
2. **Post-run proof:** before the scout's findings count, the coordinator runs `git status --porcelain` in the scout's worktree. A non-empty result (other than declared generated/ignored artifacts) invalidates the findings, triggers a verifier re-audit, and records the incident in `_handoff/HANDOFF.md`.

The verifier independently re-reads the final diff. Prompt wording alone is not evidence.

## Cross-Cockpit Single Writer

`t3-ctl.mjs launch` and `opencode-ctl.mjs spawn` contend on the same OS-temp launch lease: both hash the canonical workspace directory (realpath, trailing separators stripped, lowercased on Windows) into `agent-overwatch-launch-<sha256>.lock`, so two cockpits cannot silently start two writers for one tree. T3 assigns worktree paths server-side, so the pre-launch phase is leased by project and base ref and the resulting path is reconciled with `t3_worktree_list`.

The residual gap is explicit: **T3 serializes turns per thread, not writers per path.** A second thread bound to an existing worktree can still write there. The coordinator must check `t3_thread_list` plus `git worktree list` before assigning a lane, and the verifier must treat a shared path as a failed isolation gate.

## Failure Modes

| Failure | Symptom | Recovery |
| --- | --- | --- |
| Dirty launch | Uncommitted work missing from the worktree | Stop; commit or stash explicitly; relaunch with a clean base |
| Scout wrote files | `git status --porcelain` is non-empty in a read-only lane | Discard findings, interrupt the scout, re-audit with the verifier |
| Verifier backlog | Implementers finish faster than verification | Pause new implementer lanes; add independent verifier lanes only for independent surfaces |
| Severe pressure | Builds stall, lanes time out | Pause every lane, including the coordinator; wait for pressure to clear or hand off |
| ToS violation | Plan names Antigravity for batch work | Fail closed, reroute to OpenCode/API, and record the rejection |
| Fixed-number drift | A plan assumes a fleet size instead of demand | Replan with `--phase`/`--pressure`; treat any numeric bound as an explicit operator choice |

## Verification Gates

An overlay run is complete only when the base gates pass: `npm test`, `npm run audit:docs`, `npm run pack:check`, the tracked-tree privacy scan, and (for a release) `npm run release:check`. The coordinator records the roster, pressure reading, phase, verifier verdict, and any residual gap in `_handoff/HANDOFF.md`. See [`../how-to/run-an-opt-in-swarm.md`](../how-to/run-an-opt-in-swarm.md) for the operator procedure and [`../reference/cli-tools.md`](../reference/cli-tools.md) for the planner flags.
