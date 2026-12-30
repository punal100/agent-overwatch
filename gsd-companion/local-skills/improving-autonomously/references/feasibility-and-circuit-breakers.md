# Feasibility Hard-Brakes, Circuit Breakers & Window Closeout

On-demand reference for `improving-autonomously`. Pair 4-part stretch framing with upfront feasibility checks, deterministic no-progress halts, outcome-first compute allocation, and clean window closeout.

## 1. Feasibility & Futility Gate (Paired With Stretch Framing)

Validate physical, data-quality, and architectural feasibility BEFORE dispatching multi-hour runs or accepting an ambitious target:

1. **Pre-Run Feasibility Check:** Confirm live inputs, hardware capabilities, dataset integrity, and active operator directives support the target outcome. Verify prior `operator-words*.md` boundaries so retired or out-of-scope pursuits stay excluded.
2. **First-Class `INFEASIBLE` / `PREMISES_BROKEN` Stop Verdict:** Treat an evidence-backed `INFEASIBLE` or `PREMISES_BROKEN` verdict as a **clean pass**, strictly equivalent to closing an automatable task.
   Emit `(target, falsifying evidence on disk, violated physical/data/spec constraint, concrete feasible alternative)` and stop immediately when degraded inputs, impossible geometry/optics, or contradictory constraints make the requested bar unachievable.
3. **Zero Sunk-Cost Grinding:** Challenge flawed premises directly instead of softening external proof bars, mutating test fixtures, or running extra tuning sweeps over unrecoverable data.

## 2. No-Progress & Diminishing-Returns Circuit Breaker (`K=2`)

Track a compact per-cycle state tuple `(root_failure_signature, primary_outcome_metric, closed_journeys)` on disk across autonomous iterations:

- **Consecutive Zero-Delta Halt (`K=2`):** Halt the active loop and escalate to `/gsd-debug --diagnose` or an operator decision after **2 consecutive runs** with `delta_metric <= 0` on the same `root_failure_signature`.
- **Repeating Action-Error Loop Halt (`>= 3`):** Abort immediately when the same command, endpoint error (`HTTP 4xx`/`5xx`), or failing assertion repeats **3 or more times** without a product code change clearing the root cause.
- **Zero-Closure Commit-Burst Stop:** Pause and re-scope whenever an extended commit burst closes `0` phases, `0` user journeys, or `0` failing E2E tests.

## 3. Outcome-Over-Utilization & Anti-Displacement Gate

Tie parallel concurrency and compute allocation strictly to verified open outcomes rather than raw hardware utilization percentages:

- **Gate-First Allocation:** Saturate idle CPU/RAM headroom ONLY on verified open phases, file-disjoint workstreams, and real failing test suites.
- **Idle Hardware Beats Synthetic Displacement:** Keep idle GPUs, workers, and remote hosts **idle** rather than queueing offline synthetic stress sweeps, resolution matrices, or speculative ablations while live product UI E2E journeys remain failing.
- **Product Flows Before Meta-Harnesses:** Fix broken baseline product wiring, APIs, and core user journeys BEFORE building or expanding elaborate autonomous testing harnesses around them.

## 4. Unattended Window Closeout Gate

Execute every item below before declaring an unattended window complete:

1. **Flush Stale Verification Receipts:** Re-verify modified phases on current `HEAD` (`/gsd-execute-phase <N> --no-transition`) so `VERIFICATION.md` reflects real disk state.
2. **Prune Clean Merged Worktrees:** Remove clean merged git worktrees and stale temporary branches so active trees stay uncluttered.
3. **Graduate `.cache/` Scratch Tests:** Check `.cache/` test scripts for graduation or cleanup and confirm zero untracked binaries pollute git.
4. **Mirror Complete Privacy-Scrubbed Media Bundles:** Mirror full result artifacts (videos, screenshots, scorecards, debriefs -- beyond summary `.md` files) additively with `_COMPLETE.json` written strictly last and verified via `rclone check --one-way --size-only` (`0` diffs).
5. **Honest Safety Boundary:** Hold `git push`, tags, publishes, and destructive deletes for explicit approval, and never hide an infeasible target or zero-progress stall behind synthetic runs.
