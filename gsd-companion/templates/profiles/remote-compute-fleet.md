# Opt-In Profile: Remote Compute & Accelerator Fleet (`remote-compute-fleet`)

Optional project-agnostic profile for repositories offloading heavy builds, benchmarks, simulations, or evaluation sweeps to remote hosts or hardware accelerators. Include this profile only in projects operating remote compute nodes.

## 1. Priority Ordering, Parallel Fan-Out & Current-`HEAD` Enforcement

- **Headroom-Aware Parallel Fan-Out:** Measure live CPU, RAM, and accelerator headroom and fan out parallel file-disjoint workstreams and concurrent test shards within safe headroom and `sessionCaps` rather than trickling 1 worker while open phases sit idle.
- **Close Blocking Gates First:** Resolve open requirement, production-wiring, and core integration gates before scheduling auxiliary sweeps, ablations, or exploratory runs.
- **Exact-Commit Enforcement:** Stamp every remote job launch manifest with the exact target commit SHA (`job.headSha === HEAD`). Abort or supersede stale-commit waves whenever `HEAD` advances on the tracked branch.
- **Workstation Responsiveness:** Offload multi-minute builds, heavy benchmark loops, and large test suites to designated remote compute hosts so the interactive workstation stays responsive.

## 2. Host Lease Expiry, Liveness & Failover

- **Pre-Launch Liveness & Lock Verification:** Before launching work or clearing any lockfile, run 1 compound host probe checking hostname, active compute PIDs, shared lockfiles under `<lock-dir>`, free disk space, and uptime:
  ```sh
  ssh <host-alias> "hostname; <accelerator-status-cmd>; ls -la <lock-dir>/*.lock 2>/dev/null; df -h /; uptime"
  ```
- **Lease-Expiry Guard:** Record `(owner, repo, head_sha, started_utc, lease_ttl_minutes)` in each host lockfile. Reclaim expired leases strictly after verifying zero live compute PIDs across sibling projects on shared hardware.
- **Detached Runs & Clean Failover:** Launch long remote jobs detached (`nohup` or session manager) logging into repo `.cache/`; when a primary host is offline or saturated past threshold, fail over to a healthy idle host and verify toolchain versions before starting.

## 3. Atomic Receipts, Parity & Honest `EXTERNAL` Reporting

- **Commit Before Stamping Receipts:** Land the clean local commit first, stamp exact `git_head` inside `_COMPLETE.json`, and upload `_COMPLETE.json` strictly last when mirroring `results/<run-id>/`.
- **Honest `EXTERNAL` Labeling:** When a required hardware target, accelerator host, or remote dataset is unreachable, report it explicitly as unverified and log an `EXTERNAL` row `(gate, reason unrunnable locally, exact unblock command, owner)`.
- **Measured Turnaround ETAs:** Estimate turnaround from `open_gates x measured_cycle_time` using observed remote job durations.

## 4. Safety Boundary

Never clear a shared compute lockfile while a live compute PID is active, and keep host credentials, private keys, and internal LAN IP addresses out of tracked repository files.
