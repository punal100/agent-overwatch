# Opt-In Profile: Remote Compute & Accelerator Fleet (`remote-compute-fleet`)

Optional project-agnostic profile for repositories that offload heavy builds, benchmarks, simulations, or training/evaluation sweeps to remote hosts or hardware accelerators. Include this profile only in projects operating remote compute nodes.

## 1. Gate-First Compute Priority & Fresh-HEAD Enforcement

- **Gate-First Priority:** Close blocking requirement, production-wiring, and core integration gates before scheduling auxiliary sweeps, ablations, or exploratory R&D runs.
- **Fresh-HEAD Rule:** Stamp every remote job launch manifest with the exact target commit SHA (`job.headSha === HEAD`). Abort or supersede stale-commit compute waves immediately whenever `HEAD` advances on the tracked branch.
- **Workstation Offload Discipline:** Keep the interactive coding workstation responsive by offloading multi-minute builds, heavy benchmark loops, and large test suites to designated remote compute hosts.

## 2. Host Lease-Expiry, Pre-Launch Liveness & Failover

- **Pre-Launch Liveness & Lock Verification:** Before launching work or clearing any lockfile, batch a single host probe verifying hostname, active compute PIDs, all shared lockfiles under `<lock-dir>`, free disk headroom, and host uptime:
  ```sh
  ssh <host-alias> "hostname; <accelerator-status-cmd>; ls -la <lock-dir>/*.lock 2>/dev/null; df -h /; uptime"
  ```
- **Lease-Expiry Guard:** Record `(owner, repo, head_sha, started_utc, lease_ttl_minutes)` in each host lockfile. Treat expired leases with zero live compute PIDs as reclaimable after verifying live process state; verify sibling-project PIDs before reclaiming shared hardware.
- **Clean Failover & Detached Execution:** Launch long remote jobs detached (`nohup` or session manager) with explicit log paths inside repo `.cache/`; when a primary host is offline or saturated past threshold, fail over to a healthy idle host and verify bootstrapped toolchain versions before launching.

## 3. Atomic Receipts, Parity & Honest `EXTERNAL` Labeling

- **Commit-Before-Stamp Receipt Rule:** Land the clean local commit first, then record exact `git_head` inside `_COMPLETE.json` and upload `_COMPLETE.json` strictly last when mirroring `results/<run-id>/` artifacts.
- **Honest `EXTERNAL` Classification:** When a required hardware target, accelerator host, or remote dataset is unreachable, report the host explicitly as unverified and record an `EXTERNAL` row `(gate, reason unrunnable locally, exact unblock command, owner)` rather than inferring pass state from cached logs.
- **Measured Cycle-Time ETAs:** Compute fleet turnaround estimates from `open_gates x measured_cycle_time` using real observed remote job durations.

## 4. Safety Boundary

Never clear a shared compute lockfile while a live compute PID is active, and keep host credentials, private keys, and internal LAN IP addresses out of tracked repository files.
