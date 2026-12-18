# Pre-Live Audit & Edge-Case Kickoff

Load standing `Skills` and follow `t3-code-agent` for `mode: "steer"` and safe `t3_queue` drain rules, keeping `agent-harness` gates loaded.

- Verify live state from `operator-words.md`, `GOAL.md`, `TODO.md`, `_handoff/HANDOFF.md`, live threads, worktrees, and recent diffs; open with `Verified against:` naming those sources.
- Pin `projectId` on `t3_thread_list(projectId=..., includeSubagents=true)` in a single-project chat even on short recovery messages; use `allProjects=true` only for an explicit fleet view.
- Research external failure modes (official docs, papers, issue trackers, forums) and report cited findings first; guard against configuration-scope blindness, deprecated features, negative claims without evidence, and single-source reliance.
- Audit edge cases: bug hunt, empirical reproduction, property-based and regression tests for implicit invariants, hardcodes, and anti-substitution checks; mark mocked or synthetic proxies `PARTIAL` instead of `DONE`.
- Profile real bottlenecks with measured before/after evidence and coupled guardrails; prove first-time-user UI/UX discoverability against real feedback and guidelines; record the operator directive verbatim in `docs/reference/requirements/operator-words.md` before implementation.
- Resolve lane tiers via `overwatch.mjs models --repo . --tier <orchestrator|bulk|verifier-high|verifier-bulk|cron> --json` with `.agent-harness.local.json` overrides; use event-driven `delegate_task` (`parentThreadId` + callbacks) instead of disconnected `t3_thread_launch`/`360s` timer polling.
- Spin up `2-4` parallel worktrees under the main session (`<= 1` writer each, explicit `modelSelection`, independent read-only verifier) and reconcile `TODO.md`, `_handoff/HANDOFF.md`, and raw `.md` Drive `INDEX.md`/`docs/`.
- Prove `agent-harness` gates from live evidence: tests, `overwatch.mjs verify`, `overwatch.mjs audit --stage all --strict`, `overwatch.mjs doctor --redact-paths --strict`; verify raw `.md` `INDEX.md`, `docs/`, `drive-code-sync.mjs --audit-workspace`, receipt SHA, and `DRIVE_CODE_MIDWAVE_LAG`/`DRIVE_CODE_STALE_HEAD`/`DRIVE_CODE_RECEIPT_STALE` tiers.
- Require an independent read-only adversarial verifier (`edit: deny`) applying Omission Audit, Wiring & Default-Path Check, Fresh-Artifact Check, and apply Provider-Blip Hysteresis with one clean retry before failing `bulk tier` to `high-reasoning tier`.
- Prove target-host runtime (`runtimeProof.hosts`, GPU/CUDA/TRT utilization, fail closed on `RUNTIME_CPU_FALLBACK`), raw-artifact never-blame-input, and cold-start launchability (bootstrap/server/UI) pre-sign-off; confirm successor `running` (`--successor-running true`), escalate 2-turn `VIOLATION` (`--violation <code>`, `VIOLATION_ESCALATION_REQUIRED`) to cleanup; `Always allow` Turn 1 + `<= 20`-line handoffs.
- Keep unchanged reports delta-only `<= 12-15` lines, `overwatch-*` skills synced, `duplicate-skill-dirs` clean, and `overwatch.mjs archive` current.
