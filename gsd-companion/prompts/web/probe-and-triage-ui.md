# probe-and-triage-ui — Dispatch Live Browser E2E Probe & GSD Triage

**When to use:** Launching live compiled-stack human-like browser E2E probing, horizontal clipping and micro-UX verification, local `.cache/e2e-media/` capture, and 3-tier GSD remediation from Web (edit Line 2).

```text
@LocalPC @T3 Code @auditing-visual-ui @supervising-cockpit
Target: [PRIMARY_WORKFLOW_OR_FULL_APP] | RunId: [RUN_ID_OR_AUTO]

Assume the locked project and follow `auditing-visual-ui` and `supervising-cockpit`. Probe Line-2 Target against the live compiled stack using Line-2 RunId.

1. **Pre-Flight Check:** Verify clean target worktree, global `t3_thread_list` (`maxActiveFrontierSessions: 1` for live UI/visual checks), browser MCP / `CHROME_BIN` readiness (`could_not_look` = `NOT RUN`), and `.planning/config.json`.
2. **Dispatch `probe-and-fix-ui`:** Launch column-0 `probe-and-fix-ui` (`<= 2,400` chars) with verbatim `modelSelection`, requiring Step-1 native loading, visible-cursor `Primary 1 -> N` + exploratory + pairwise sweeps, and `executed_specs / total_specs`.
3. **Checks, Media & Bounds:** Enforce `overflow-x-auto` clipping checks, untracked `.cache/e2e-media/` captures, tracked `docs/audits/ui-reviews/` reports, fixing root causes + tests before broad sweeps, and max `2` `/gsd-ui-review` polish rounds.

Open with `Verified against:` (short `HEAD` SHA, global frontier count, media path, full thread ID) and report separate Automatable vs External counts.

Done when: `probe-and-fix-ui` is `running` on an idle worktree with live proof criteria confirmed under `Verified against:`.
```
