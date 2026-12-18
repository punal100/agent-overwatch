# Multi-Project Compute Policy

Two repositories on one workstation is normal. Two repositories saturating the same exclusive resource at the same time is not. This policy is optional, generic, and applies to any local harness: when a host runs more than one project, the operator and the supervisor agree on **who owns the machine right now**.

## The problem

A single workstation may have one shared accelerator/compute pool, one thermal budget, one disk, and (when projects use Drive/rclone) one cloud rate limit. When two agents launch heavy work simultaneously:

- builds and renders slow down non-linearly and time out;
- a shared accelerator/driver may reset or throttle, producing misleading "code broke" failures;
- disk headroom can fall below the `minSystemFreeGiB` floor;
- two repositories can compete for the same cloud folder or rclone account (when project uses Drive/rclone);
- a supervisor cannot tell which run caused a regression.

Prompt-only rules do not hold over long runs. The fence must be a visible file plus a check in the wakeup loop.

## How the compute fence model works

The compute fence treats each contested host capability (for example `gpu` when an accelerator is shared, `cpu-heavy`, `disk-heavy`, `network-heavy`, `drive-sync` when the project uses Drive/rclone) as an explicit, named lease rather than an unspoken convention. At any point in a wave, at most one repository holds `owner` status for a given resource while competing repositories remain `paused` for that capability.

Recording the active owner as a plain `Compute Lease` line in `_handoff/HANDOFF.md` makes contention observable across sessions without leaking hardware serial numbers or machine names:

```text
Compute Lease: <shared-resource> -> <owned-project> (until wave closes) | paused: <other-project>
```

Because both the supervisor wakeup and the local harness inspect that lease before launching expensive builds, renders, training runs, or Drive syncs, neither side needs unbounded retries or ad-hoc process killing. When a wave closes at a merge, rotation, or failure boundary, the lease clears cleanly so the waiting repository can take ownership.

## Why wakeup visibility matters

The unified `scripts/agent/overwatch.mjs wakeup` gathers git, worktree, disk, inbox, OpenCode, Antigravity, and (when the project uses Drive/rclone) rclone lock plus raw `.md` Drive `INDEX.md` (with mandatory `docs/`) telemetry in one pass. Placing the compute lease beside those signals keeps resource ownership visible during routine supervision rather than buried in conversational history.

## Fidelity is part of the same lease

Ownership does not permit substitution. If a heavy render or model run is fenced out and a cheaper proxy is used to keep moving:

- mark the result `PARTIAL`;
- name the exact substitution and the reason;
- keep the requested artifact as an open requirement;
- never mark the task `DONE` without operator sign-off.

See the **Anti-Substitution Fidelity Gate** in `harness/agents/verifier.md` and `orchestrator/workflows/recovery-playbooks.md`.

## Runtime proof and queued-run hygiene

The compute lease and `runtimeProof` config describe the same declared target host(s) (`runtimeProof.hosts` or the `Compute Lease` line; `requireAccelerator`, `requiredRuntimes`, `minGpuUtilizationPercent`, `proofPath`, `maxProofAgeHours`). `runtimeProof` is disabled by default and stays quiet (`not-configured`, `ok: true`) for non-accelerator repos. When hosts or required runtime capabilities are declared, verify every declared host on target without silent local or degraded fallback: confirm each declared capability is linked/true on that host and, when `requireAccelerator` is true or `requiredRuntimes` includes "gpu", confirm a real device and non-zero utilization and fail closed on silent CPU fallback (`RUNTIME_CPU_FALLBACK`) rather than treating a local run as proof. When a build is broken, cancel queued runs immediately and keep the next job pre-staged; record target-host proof before claiming a declared-host result.

## What this policy does not do

- It does not identify hardware, vendors, drivers, or machines.
- It does not replace an OS-level scheduler or container quota.
- It does not authorize killing another project's process; pause and coordinate.
- It does not weaken the single-writer rule inside one repository. One writer per worktree still applies.
