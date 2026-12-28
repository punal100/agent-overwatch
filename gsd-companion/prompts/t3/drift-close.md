# drift-close — Verification Drift Audit, 3-Tier Gap Closure & Milestone Close

**When to use:** Pure 1-click audit and closure of open verification, wiring, CI-baseline, and `.planning/` drift via `/gsd-verify-work`, `/gsd-audit-fix`, `/gsd-debug --diagnose`, and 3-tier GSD routing inside a T3 Code thread.

```text
/goal # Mission -- Verification Drift Closure & Safe Milestone Close
Audit `.planning/`, live wiring, CI baseline, and `.agents/local/checklist.md` against `HEAD`, close drift via 3-tier `@opengsd/gsd-core` routing, and close verified milestones cleanly. Follow `AGENTS.md` and `gsd-local-orchestrator`.

# Step 0 -- Resume, Pinning & Dirty-Tree Guard
- Cold resume from stream `STATE.md` (or `.planning/STATE.md`) + `git log --oneline -15`; read `.agents/local/{checklist.md,models.json}` via root pointer; scratch in `.cache/`.
- Pin `GSD_WORKSTREAM` + `GSD_SESSION_KEY` + space-form `--ws` inside a stream; preserve root `.planning/{PROJECT.md,STATE.md,config.json}` and `.planning/active-workstream` (`workstream.complete` on default branch post-merge).
- On a dirty tree, fresh RO verifier audits/commits/reverts carried-over edits first. Keep `1` writer/worktree; escalate to fresh Planner after 2 failed repairs.

# Part 1 -- 6-Point Drift, Wiring & CI-Baseline Audit
Verify all 6 checks directly against disk and live runners:
1. **Dirs & `W019`:** Canonical `.planning/` root (`0` stray files, `0` unconsumed `.gsd-allow-shrink`); `NN-slug` phase dirs.
2. **ROADMAP/STATE & Probing:** Disk matches `ROADMAP.md`/`STATE.md`; `.planning/config.json` enables `deep_verify`, `deep_verify_all_phases`, `live_dom_uat`, `ui_interaction_capture`, `skip_discuss: false`.
3. **YAML `status:`, `fails_when` & Receipts:** Valid YAML `status:` (`passed`/`gaps_found`/`human_needed`) on `VERIFICATION.md`, `check verify-failure-directions` (`fails_when`), and `receipt.headSha === HEAD`.
4. **Live Wiring & CI Baseline:** Real production wiring, zero unwired meta-gates or orphaned `tests/*`, zero ungraduated `.cache/` scripts, green baseline build/typecheck/tests, shrinking-allowlist ratchets (`unexpected` and `stale` empty).
5. **Traceability & Checklist:** Zero `Pending` on executed reqs, refreshed `<= 6 KB` `.agents/local/checklist.md`, `npx @opengsd/gsd-core@latest --opencode --global` (or `/gsd-update`) parity after `model_overrides`.
6. **GSD CLI:** `state.validate --strict` (`valid === true && scope === "complete"`), `validate consistency`/`health`, `audit-open`, `init manager` clean.

# Part 2 -- 3-Tier Gap Closure & Safe Milestone Close
- Run `/gsd-verify-work` on `stale`/`human_needed`, `/gsd-debug --diagnose` on unclear bugs, `/gsd-audit-fix` for UAT drift. Route fixes: `/gsd-fast` (`1-2` files + test), `/gsd-quick --discuss` (`2-5` files), or `/gsd-plan-phase --gaps` -> `/gsd-execute-phase --gaps-only` (`> 5` files).
- Once verified, run `/gsd-audit-milestone` -> `/gsd-complete-milestone` (`--dry-run` -> `--confirm`), guarding quirks (req split, roadmap re-derive, `.gsd-allow-shrink` cleanup, `STATE.md` sync). Register deferrals via `audit-open acknowledge`, report `EXTERNAL` honestly (`software-complete; release blocked on EXTERNAL rows`), submit `goal_report` `complete`.

Done when: 6-point drift, live wiring, CI baseline, `state.validate --strict` (`valid === true && scope === "complete"`), `fails_when`, `<= 6 KB` checklist, clean `git status --short`, and `goal_report` pass on `HEAD`.
```
