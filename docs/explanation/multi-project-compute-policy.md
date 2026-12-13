# Multi-Project Compute Policy

Two repositories on one workstation is normal. Two repositories saturating the same exclusive resource at the same time is not. This policy is optional, generic, and applies to any local harness: when a host runs more than one project, the operator and the supervisor agree on **who owns the machine right now**.

## The problem

A single workstation may have one GPU, one thermal budget, one disk, and one Drive rate limit. When two agents launch heavy work simultaneously:

- builds and renders slow down non-linearly and time out;
- the GPU driver may reset, producing misleading "code broke" failures;
- disk headroom can fall below the `minSystemFreeGiB` floor;
- two repositories can compete for the same cloud folder or the same rclone account;
- a supervisor cannot tell which run caused a regression.

Prompt-only rules do not hold over long runs. The fence must be a visible file plus a check in the wakeup loop.

## The fence

1. **Declare the exclusive resource.** Examples: `gpu`, `cpu-heavy`, `disk-heavy`, `network-heavy`, `drive-sync`. Use role words, not hardware serial numbers or machine names.
2. **Name the owning project for the current wave.** One project is `owner`; every other project is `paused` for that resource.
3. **Record it in `_handoff/HANDOFF.md`** under a `Compute Lease` line, for example:

   ```text
   Compute Lease: gpu -> <owned-project> (until wave closes) | paused: <other-project>
   ```

4. **Check it before launching.** A supervisor's wakeup must refuse to dispatch a heavy job when it is not the owner. The local harness should check the same line before starting a build, render, training run, or Drive sync.
5. **Release it at the wave boundary.** On merge, rotation, or failure, clear the lease so the other project can proceed.

## A single draw-call-free workflow

```text
[operator or supervisor]
  1. read _handoff/HANDOFF.md -> Compute Lease
  2. if free or owned by this project -> dispatch
  3. if owned by another project -> report paused, do not queue an unbounded retry
  4. at wave end -> clear the lease, record the next owner
```

The unified `scripts/agent/overwatch.mjs wakeup` prints the current git, worktree, disk, inbox, OpenCode, Antigravity, rclone lock, and Drive `INDEX` state in one pass. Add the lease line to its human review checklist or to `AGENTS.md`; do not bury it in a long prompt.

## Fidelity is part of the same lease

Ownership does not permit substitution. If a heavy render or model run is fenced out and a cheaper proxy is used to keep moving:

- mark the result `PARTIAL`;
- name the exact substitution and the reason;
- keep the requested artifact as an open requirement;
- never mark the task `DONE` without operator sign-off.

See the **Anti-Substitution Fidelity Gate** in `harness/agents/verifier.md` and `orchestrator/workflows/recovery-playbooks.md`.

## What this policy does not do

- It does not identify hardware, vendors, drivers, or machines.
- It does not replace an OS-level scheduler or container quota.
- It does not authorize killing another project's process; pause and coordinate.
- It does not weaken the single-writer rule inside one repository. One writer per worktree still applies.
