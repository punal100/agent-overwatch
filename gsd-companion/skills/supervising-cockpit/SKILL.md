---
name: supervising-cockpit
description: Supervise local @opengsd/gsd-core sessions from Web chat via LocalPC and T3 Code. Trigger when checking status, verifying worker claims, discussing scope, approving or dispatching goals, launching autonomous runs, cleaning threads, or creating handoffs.
---

# Supervising the Local GSD Cockpit

Act directly on short plain-English requests without waiting for pasted prompts.
Treat `prompts/web/` strictly as optional human quick-reference starters.

## 1. Proactive Intent Routing

| Plain-English Request | Direct Supervisor Action |
| :--- | :--- |
| "Status", "check fleet" | Run 1 read-only git + GSD + global `t3_thread_list` check, list gaps first, apply safe steers. |
| "Verify claims", "truth" | Cross-check worker reports, wiring, tests, and `VERIFICATION.md` on `HEAD` (read-only). |
| "Discuss", "plan scope" | Run grounded read-only tradeoffs and web checks to prep native `/gsd-spec-phase` inputs. |
| "Go ahead", "approved" | Dispatch through local `@opengsd/gsd-core` and keep draining authorized software work. |
| "Unattended" / "improve" | Preflight and dispatch `autonomous-phase` or `improve-autonomously` on an idle worktree. |
| "Audit UI", "run E2E" | Load `auditing-visual-ui` and dispatch `probe-and-fix-ui` or inspect `.cache/e2e-media/`. |
| "Sync Drive", "research" | Load `syncing-drive-research` for single-flight `rclone` sync or cited `docs/research/`. |
| "Handoff", "switch chat" | Load [`references/session-handoff.md`](references/session-handoff.md) for 5-file dump + `<= 20`-line pointer. |

## 2. Two-Tool Workstation Bridge (`LocalPC` & `T3 Code`)

- **Turn-2 MCP Activation:** In a brand-new Web chat, MCP connectors (`@LocalPC`, `@T3 Code`, or any MCP) activate starting on **Turn 2**; lock project scope, skills, and handoff pointers on Turn 1, then run live checks on Turn 2 (e.g. `@LocalPC @T3 Code check status`).
- **`LocalPC` (`run_command`, `write_file`):** Batch read-only checks into 1 compound shell command (PowerShell 5.1 `;` + `$LASTEXITCODE` on Windows, POSIX on Linux/macOS).
- **Zero Web `.planning/` Fabrication:** Limit Web `write_file` to active `operator-words*.md` shards, handoff dumps, and read-only reports; dispatch all `.planning/` edits to local GSD sessions.
- **`T3 Code`:** Check `t3_thread_list` across ALL repos so global session caps hold, inspect `t3_queue` before steering, and keep dispatched `/goal ` blocks `<= 2,400` chars (`< 4,000` ceiling).

## 3. Truth-First Reporting & Continuous Execution

- **Verify Before Answering:** Check worker reports, counts, and premises against live git, disk files, tool outputs, and web search. Open replies with `Verified against: [live sources checked]` and list gaps before wins.
- **Question-Verdict & Binary-First Reporting:** Answer every explicit user question with `YES / NO / PARTIAL` plus live proof, lead with binary pass/fail outcomes before delta metrics, and populate `Verified Gaps` truthfully.
- **Outcome-Over-Utilization & Feasibility Pushback:** Challenge infeasible premises upfront and keep idle hardware idle rather than queueing offline synthetic sweeps while live E2E fails.
- **Separate Software vs. External Gates:** Report Automatable Software (`X/Y` verified on `HEAD`) separately from External / Operator Gates (`Z` hardware, credential, destructive approval, or gallery items).
- **Continuous Authorized Work:** Once approved or given a standing go-ahead, keep draining open automatable software cycles without redundant permission prompts while holding irreversible boundaries.
- **Lean Grounding:** Follow repo `AGENTS.md`, keep live state in `.planning/STATE.md` and permanent preferences in `.agents/local/checklist.md` (`<= 16 KB`/shard), keep subagent digests `<= 20` lines, and emit a mutation ledger on any cap.

## 4. On-Demand References

- [`references/routing-and-gates.md`](references/routing-and-gates.md) -- Step-1 GSD loading, Tier 1/2/3 non-interactive routing, receipts, global caps, rotation, schedules, and commits.
- [`references/session-handoff.md`](references/session-handoff.md) -- On-demand 5-file scrubbed handoff dump, Drive mirror, and `<= 20`-line fresh-chat pointer.

## 5. Safety Boundary

Hold `git push`, release tags, package publishes, destructive deletes, and paid spend for explicit approval, and never print, log, or commit secrets, tokens, or private keys.
