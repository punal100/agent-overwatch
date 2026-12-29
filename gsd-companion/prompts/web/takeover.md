# takeover — Fresh Web Chat Takeover & Pointer Handoff

**When to use:** Starting a brand-new Gemini Web supervisor chat (edit only Line 2 `Project:` in Block A), or pasting Block B as-is to emit a `<= 20`-line pointer handoff before rotating out of a long chat.

### A. Start a Brand-New Project Chat

```text
@LocalPC @T3 Code @gsd-t3-cockpit @drive-research-sync
Project: [PROJECT_NAME]

Lock this chat exclusively to the Line-2 project, resolving its local repo root and Google Drive mirror from live workspace state. Apply anti-parroting truth verification and Thin-Coordinator isolation (`<= 20`-line summaries) per the bundled skills.

Run 1 compound read-only shell command via `run_command` to verify live disk state:
1. Git, rules & standing checklist: `git branch --show-current`, `git status --short`, `git log --oneline -15` (flag any commit leaking model names, session/harness IDs, private metadata, or AI `Co-Authored-By:` trailers; enforce clean technical Conventional Commits), `git worktree list`, `git branch --merged`, repo `AGENTS.md`, and permanent standing nitpicks at `.agents/local/checklist.md` (or tracked `docs/reference/standing-checklist.md`; flag if `> 16 KB` per active shard or overwritten with transient status dumps, since `.planning/STATE.md` + `HANDOFF.*.json` + `/gsd-audit-uat` own live sprint state).
2. GSD runtime, hooks, MCPs & health: `gsd-tools runtime-identity` (`@opengsd/gsd-core >= 1.26.0` hook adapter), `.planning/{STATE.md,ROADMAP.md,config.json}` (verify `hooks.workflow_guard: true`, `hooks.community: true`, `workflow.text_mode: true`, `deep_verify`, `deep_verify_all_phases`, `live_dom_uat`, `ui_interaction_capture`, `skip_discuss: false`, `claude_md_assembly.mode: "link"`), browser MCP readiness (`could_not_look` = `NOT RUN`), `.planning/workstreams/`, active requirements, `VERIFICATION.md` (`verification.status === "passed"` + `covered_digest`), and `gsd-tools.cjs` (`state.validate --strict` checking `valid === true && scope === "complete"`, `validate health`, `validate consistency`, `audit-open`, `init manager`).
3. Requirements, research & Drive parity: active `docs/reference/requirements/operator-words*.md` shards (`< 14 KB`), `docs/research/README.md`, and read-only Drive parity + case-collision check when `rclone` count is `0`.
4. Global fleet, schedules & models: active and settled T3 Code threads across ALL active repos via `t3_thread_list` (full untruncated IDs, verifying global cross-project `sessionCaps.maxActiveFrontierSessions: 1` and `750`-item rotation headroom), active schedules, `t3_queue`, and `.agents/local/models.json` (fallback `~/.agents/models.json`).

Open your reply with `Verified against:` listing checked paths, commands, full thread IDs, and short HEAD SHA. Lead with verified gaps, failures, stale receipts, unwired gates, or dropped items BEFORE wins:
- Open gaps, failing/stale checks, hook/MCP readiness issues, `t3_queue` wedges, completed threads needing `thread-cleanup`, and open `EXTERNAL` rows (gate, reason, unblock command, owner).
- Active branch, short HEAD SHA, milestone, phase, workstreams/worktrees, probing/hooks config status, and operator-words Drive parity.
- Single recommended next action and Web prompt ID (plus matching `/goal` template ID when dispatching).

Done when: live repo, `.planning/` hooks/probing config, `<= 16 KB` standing checklist role split, GSD health (`valid === true && scope === "complete"`), global fleet/queues, gaps-first summary, and one concrete next prompt ID are reported under `Verified against:`.
```

### B. Rotate Out of a Long Chat

```text
@gsd-t3-cockpit @drive-research-sync

Assume the active locked project and its Google Drive mirror. Run an anti-parroting reality check against current repo `HEAD`, `git status --short`, `git log --oneline -15`, `.planning/STATE.md`, and standing `.agents/local/checklist.md` before emitting the handoff.

Open your reply with `Verified against:` listing checked paths, commands, and short HEAD SHA, then emit a strict `<= 20`-line copy-paste starter prompt for a brand-new Gemini Web chat. Begin Line 1 of the emitted starter prompt with the exact leading at-sign mentions matching takeover Block A Line 1, and set Line 2 to `Project:` for the locked project.

Include strictly compact disk pointers inside the `<= 20`-line handoff block:
- Locked project name, repo root label, active branch, and short HEAD SHA.
- Active milestone, current phase, hooks/probing config status, and exact active requirements plus `operator-words*.md` shard paths.
- Exact `.planning/STATE.md`, `.planning/workstreams/`, standing `.agents/local/checklist.md` (or `docs/reference/standing-checklist.md`), and `docs/research/` paths alongside `git log --oneline -15`.
- Active T3 Code threads (full untruncated IDs), worktrees, clean `t3_queue` status, active schedules, and any completed threads queued for `thread-cleanup`.
- Open verified gaps, prior-turn action items, typed deferrals, and `EXTERNAL` rows (gate, reason, unblock command, owner).
- Single next active Web prompt ID (`status-steer`, `truth-ro`, `discuss-ro`, `approve-exec`, `dispatch-goal`, `unattended-launch`, `experiment-launch`, `workstream-split`, `gsd-upgrade`, `debrief`, `fleet-rotate`, `thread-cleanup`, `test-cache-audit`, `fresh-pc-readiness`, `code-cleanup`, `web-research`, `drive-sync`, `visual-audit`, `e2e-probe-triage`, `req-reconstruct`, or `codebase-fitment-audit`).
Keep logs and full diffs on disk so the starter handoff stays pointer-only.

Done when: a reality-checked, ready-to-paste `<= 20`-line pointer handoff with exact active prompt IDs and verified open gaps is emitted under `Verified against:`.
```
