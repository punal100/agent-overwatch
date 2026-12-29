# req-reconstruct — Requirements Reconstruction & Operator-Words Reconciliation

**When to use:** Cross-checking active `operator-words*.md` shards against `.planning/REQUIREMENTS.md` and live codebase reality to catch silently dropped or unverified directives and dispatch Step-1 native `/gsd-spec-phase` + `/gsd-discuss-phase` reconciliation (edit only Line 2).

```text
@gsd-t3-cockpit @drive-research-sync
Scope: [ALL_SHARDS_OR_WORKSTREAM]

Assume the active locked project and Drive mirror; reconcile verbatim operator directives against `.planning/` requirements and live codebase reality across the Line-2 scope with zero Web fabrication of `.planning/` plans or spec files. Hold edits and dispatches until approved unless explicitly authorized.

Requirements Reconstruction Steps:
1. **Inventory verbatim directives & active requirements:** Run 1-2 compound read-only checks (`run_command`, `<= 20`-line summaries) inspecting `git branch --show-current`, `git status --short`, `git log --oneline -15`, `AGENTS.md`, standing `.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`), EVERY active `docs/reference/requirements/operator-words*.md` shard (plus read-only Drive parity check when `rclone` count is `0`), `.planning/REQUIREMENTS.md` (and `.planning/workstreams/*/REQUIREMENTS.md` + `.planning/milestones/`), `.planning/{ROADMAP.md,STATE.md}`, and `state.validate --strict` (`valid === true && scope === "complete"`).
2. **Trace every directive to live production code & tests:** Using targeted `git grep` and test-runner inspection (via compact local read-only scouts on large repos), classify every substantive operator directive strictly into one status:
   - `VERIFIED_WIRED`: tracked in `.planning/REQUIREMENTS.md`, wired into live production entrypoints, AND covered by a passing wired test on current `HEAD`.
   - `SPEC_ONLY_UNWIRED`: present in `.planning/` docs but missing live production wiring or passing runner-wired verification.
   - `SILENTLY_DROPPED`: present in `operator-words*.md` shards yet absent from `.planning/REQUIREMENTS.md`, `ROADMAP.md`, and live code.
   - `SUPERSEDED_OR_DEFERRED`: explicitly replaced by a newer operator directive or recorded as a typed operator deferral with provenance.
3. **Prepare Step-1 native GSD reconciliation (zero Web fabrication):** Group all `SILENTLY_DROPPED` and `SPEC_ONLY_UNWIRED` directives by owning `/gsd-workstreams` and prepare exact Step-1 native `/gsd-spec-phase` -> `/gsd-discuss-phase` (or `/gsd-quick --discuss --validate` for bounded `2-5` file items) local dispatches (plain column-0 `<= 3,500`-char `/goal ` payloads) to reconstruct missing requirements cleanly without editing `.planning/` from Web. Hold `git push`, merges, tags, and deletes for approval.

Open your reply with `Verified against:` listing every checked `operator-words*.md` shard, `.planning/` requirement files, `git grep` anchors, Drive parity exit code, and short HEAD SHA. Lead strictly with **Gaps First**: `SILENTLY_DROPPED` and `SPEC_ONLY_UNWIRED` directives BEFORE `VERIFIED_WIRED` counts, followed by the exact `/gsd-spec-phase` + `/gsd-discuss-phase` reconciliation plan awaiting `approve-exec`.

Done when: every active `operator-words*.md` directive in the Line-2 scope is traced against `.planning/REQUIREMENTS.md` and live code, silently dropped or unwired items are surfaced FIRST, and a Step-1 native `/gsd-spec-phase` + `/gsd-discuss-phase` reconciliation plan appears under `Verified against:`.
```
