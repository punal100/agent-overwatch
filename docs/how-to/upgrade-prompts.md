# Drop-In Auto-Upgrade Prompts

Use these copy-paste prompts to upgrade adopted project repositories and Web AI orchestrator skills to the newest `agent-overwatch` release without manually reconciling managed files, `AGENTS.md` blocks, or local settings.

## Prerequisites

- **Project repositories:** Local `git` repository with Node.js `>= 20` and either `agent-overwatch` installed (`PATH` / `npx`) or a local checkout at `<path-to-agent-overwatch>`.
- **Web AI orchestrators:** Access to the latest `agent-overwatch` repository (via GitHub, local checkout, or connected MCP bridge) alongside your saved Skills, Claude Projects, Custom GPT Instructions, or Gems.

## Procedure

1. Upgrade each local project repository by pasting **Prompt 1** into your coding agent inside the target repository.
2. Upgrade your Web AI orchestrator instructions (and optionally dispatch Prompt 1 across multiple repositories) by pasting **Prompt 2** into your Web AI chat.
3. Review the reported `git diff --stat`, gate results, and any flagged local conflicts before committing or pushing.
4. **Keep living docs modular:** keep `_handoff/HANDOFF.md` and the Drive `INDEX` a strict `<=1-page pointer map` (never per-turn/per-release narrative logs), route growing history into `docs/releases/`, `docs/decisions/`, `research/<topic>/`, and `results/YYYY-MM-DD-<label>/` small single-purpose docs, and let `audit.maxLivingDocBytes` / `audit.livingDocs` flag any over-limit living doc.

## v1.3.9 Upgrade Notes

v1.3.9 P23 standardizes Drive project docs on a strict 7-part raw `.md` layout and adds a read-only workspace hygiene audit. Apply these checks after upgrading:
1. **Standardize Drive workspaces to strict 7-part raw `.md`:** keep `INDEX.md` as a raw UTF-8 `.md` pointer map (never a native Google Doc), a mandatory dedicated top-level `docs/` folder with `docs/releases/*.md` and `docs/decisions/*.md`, focused `research/<topic>/*.md` (at or under `25` files per directory), dated `results/YYYY-MM-DD-<label>/`, `data/`, and immutable `snapshots/YYYY-MM-DD-<milestone>/`. Ban native Google Docs (`application/vnd.google-apps.document`), `.doc`, and `.docx` for agent-consumed project text docs; remove same-stem Google Doc + `.md` sibling duplicates; split `.md` docs above `50 KB` (`51200` B) into focused docs; write `_COMPLETE.json` strictly last on `results/` and `snapshots/` bundles. Author with local single-flight `rclone copyto` / `drive-code-sync.mjs` or raw `.md` upload; never create native Google Docs.
2. **Run the read-only workspace audit:** `node scripts/agent/drive-code-sync.mjs --audit-workspace --remote <remote>:<project> --strict --json` (also `overwatch.mjs sync --audit-workspace ...`; `--max-doc-bytes 51200`, `--max-dir-files 25`, `--fixture <json>` offline) calls only `rclone lsjson` and never mutates Drive. Findings are advisory (exit `0`) by default and exit non-zero under `--strict`: `DRIVE_MISSING_INDEX_MD`, `DRIVE_MISSING_DOCS_FOLDER`, `DRIVE_NON_MARKDOWN_DOC`, `DRIVE_DUPLICATE_STEM_FORMATS`, `DRIVE_DOC_MONOLITH_OR_CATCHALL`, and `DRIVE_MISSING_COMPLETE_MARKER`.
3. **Re-sync Drive skills and templates:** refresh saved copies of `orchestrator/skills/project-drive-sync/` (`SKILL.md` plus `references/`), `harness/skills/overwatch-drive-ship/` (`SKILL.md` plus `references/`), and the managed `AGENTS.md` block; then run `doctor --repo . --redact-paths --strict`, `audit --repo . --stage all --strict`, and `node scripts/verify-release.mjs --allow-untagged`.

## v1.3.8 Upgrade Notes

v1.3.8 adds declarative extensibility hooks, structured requirement auditing, steer/queue hygiene, Drive receipt hardening, the manifest-clean upgrade verify tier, and the P16/P17/P20 prompt-engineering and Skills refactor. Apply these checks after upgrading:
1. **Adopt declarative config hooks (optional, backward compatible):** keep existing `privacyAllow`, `hardcodeAudit`, and `requirementBlockAudit` keys; add `privacy.allowRules` / `privacy.ignorePathRegexes` for token allow-lists and repo-relative path skips, `audit.customChecks` for argv-only repo-confined audit commands, and `requirements` (`operatorWordsPath`, `archiveDir`, `requirementDir`, `goalPromptsPath`, `ignorePathRegexes`) when your requirement docs live outside the default paths. Validate with `node scripts/agent/overwatch.mjs doctor --repo . --redact-paths --strict` (`config-keys` reports nested typos such as `audit.customChecks[0].comand`). Existing files without these objects keep working.
2. **Review structured requirement and living-doc findings:** `requirementBlockAudit` now flags only structured status fields (`Status: DEFERRED`, `- **Status:** BLOCKED`, `result = blocked`), line-leading status badges/labels, bracket badges (`[PARTIAL]`), Markdown table status columns/exact-marker cells, shields.io badges, and HTML badge spans/images, while prose words like `partial` or `stub` stay clean. Set `audit.maxLivingDocBytes` (default `15360`, `null` disables), `audit.livingDocs` (default `["TODO.md", "GOAL.md", "docs/progress/TODO.md", "docs/progress/GOAL.md"]`), `audit.maxAgentsMdBytes` (default `6144`), and `audit.maxSkillLines`/`audit.maxSkillBytes` (`150`/`6144`) to keep living docs, `AGENTS.md`, and skills lean; `overwatch.mjs audit --repo . --stage all` reports `living-docs`/`living-doc-bloat`, `duplicate-skill-dirs`, `agents-md-hygiene`, and `skill-spec-hygiene` as advisory `WARN` by default and fails under `--strict`; use `overwatch.mjs archive --file <path> --apply` to archive completed living-doc history into `docs/progress/archive/`. Keep `_handoff/HANDOFF.md`, `TODO.md`, and Drive `INDEX` a strict `<=1-page pointer map` with no per-turn/per-release narrative logs, routing history into `docs/releases/`, `docs/decisions/`, `research/<topic>/`, and `results/YYYY-MM-DD-<label>/`.
3. **Steer active timer-loop thread(s) and drain handled callbacks safely:** use `t3_thread_send` with explicit `mode: "steer"` (default `mode: "steer"`) when steering the active main session or any active timer-loop thread(s) so messages land in the active turn; use `queue`/`restart` only when intentionally queueing or restarting and never `mode: "steer"` for initial `t3_thread_launch`/worker launches. Before `settle`/archiving/rotating, inspect `t3_queue` entries (message + `targetRunId`) and cancel ONLY verified handled-callback/stale/duplicate callbacks whose target run is already settled; never blind-cancel all queued entries or live/unhandled/mid-flight work, promote still-needed follow-ups to the live successor, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, and clear via `node scripts/agent/overwatch.mjs session-record --repo . --queued-stale 0` only after a genuine drain recorded in `_handoff/HANDOFF.md`.
4. **Refresh Drive receipt schema and verify the upgrade tier:** `--check-dedupe` remains strictly read-only through exact `rclone dedupe --dedupe-mode list --dry-run <remote>`; legacy `.cache/drive-sync-receipt.json` / `_DRIVE_SYNC_RECEIPT.json` receipts missing `schemaVersion` or carrying `0`/`"0"` normalize and migrate atomically to canonical `schemaVersion: 1` fields, and `wakeup --json` emits `DRIVE_CODE_RECEIPT_LEGACY_SCHEMA` until migrated (unsupported future schemas fail closed with `DRIVE_CODE_RECEIPT_SCHEMA_UNSUPPORTED`). Run `node scripts/agent/overwatch.mjs upgrade --repo . --apply --json` and confirm `upstreamShaParity.exact: true`, `manifestClean: true`, and `verifyTier: "manifest-clean"` when there are `0` conflicts and `100%` upstream SHA parity; conflicts still exit `2` and never emit the tier.
5. **Re-sync generic Skills and progressive-disclosure bundles:** replace saved copies of `orchestrator/skills/supervisor-workflows/SKILL.md` plus its seven semantic `references/*.md` files (`pre-live-audit.md`, `supervision-check.md`, `research-and-plan.md`, `hourly-wakeup.md`, `unattended-wakeup.md`, `deep-compliance-audit.md`, `harness-upgrade.md`) and route session handoffs and 12-15 wakeup rollovers directly to `orchestrator/skills/web-session-handoff/SKILL.md`. All seven skill bundles now use generic `Skills` terminology, version-neutral `agent-harness` gates, and lean progressive-disclosure `SKILL.md` entries (`<= 180` lines / `<= 9728` bytes) backed by owned per-skill `references/`. Prefer the `supervisor-workflows` skill as the primary path; keep the 8 copy-paste prompt cards in `orchestrator/workflows/web-supervisor-prompts.md` as fallback, then run `node scripts/agent/overwatch.mjs verify --repo . --skip-hooks`, `audit --repo . --stage all --strict`, and `doctor --repo . --redact-paths --strict`.

## v1.3.7 Upgrade Notes

v1.3.7 is a supervision-hardening release covering early auto-compaction rotation, stale queue drain, scheduled-tier prompt discipline, verifier gates, and provider-blip hysteresis. Apply these checks after upgrading:
1. **Re-sync templates and standing Skills:** confirm `AGENTS.md` managed-block markers moved to `1.3.7`, then re-sync the skill bundles (`SKILL.md` plus `references/`) for `orchestrator/skills/t3-code-agent/SKILL.md`, `orchestrator/skills/pc-dev-workspace/SKILL.md`, and `orchestrator/skills/project-drive-sync/SKILL.md` (preserving frontmatter descriptions and the Line-5 `MANDATORY PRE-RESPONSE GATE (ZERO-PARROT)` byte-for-byte). They now codify early compaction rotation (`SESSION_COMPACTED`), stale `t3_queue` callback drain before `settle` (`STALE_QUEUE_CALLBACKS`), the forced 5-field scheduled wakeup checklist (`QUEUE_CLEANUP`, `DRIVE_RECEIPT`, `ORCHESTRATOR_GATE`, `STALL_&_PARALLEL`, `EXTERNAL_SEARCH` with `NO_NEW_WAVE_DELTA`), 1x hourly max cadence with 12-15 wakeup `web-handoff` rotation, `RESEARCH_EVIDENCE` / `RESEARCH_NEEDED:` plus before/after performance measurements on worker slices, the three verifier gates (Omission Audit, Wiring & Default-Path Check, Fresh-Artifact Check), Provider-Blip Hysteresis (verify `orchestrator_capabilities` + 1 clean retry before bulk-to-high-reasoning failover; never write unverified transient outages to `_handoff/HANDOFF.md`), and strict Thin-Coordinator enforcement.
2. **Adopt the v1.3.7 telemetry flags:** record compaction and stale queue state with `node scripts/agent/overwatch.mjs session-record --repo . --compacted <true|false> --queued-stale <n>` (fields `compacted` and `queuedStaleCount`), then check `node scripts/agent/overwatch.mjs wakeup --repo . --json` for `sessionHealth.compacted`, `sessionHealth.queuedStaleCount`, the critical `SESSION_COMPACTED` warning (triggers immediate rotation even below `150m` / `800` / `30` cutoffs and fails `wakeup --strict`), the advisory `STALE_QUEUE_CALLBACKS` warning (drain stale `t3_queue` callbacks before `settle`), and `report.drive.receipt` (`DRIVE_CODE_STALE_HEAD` / `DRIVE_CODE_RECEIPT_STALE` when the live `code/_DRIVE_SYNC_RECEIPT.json` SHA disagrees with local `HEAD`).
3. **Regenerate schedules and refresh docs:** re-create saved schedules from `node scripts/agent/overwatch.mjs prompt --kind web-schedule --repo .` (5-field checklist, at most 1x hourly max, rotate the supervision thread every 12-15 wakeups via `overwatch.mjs prompt --kind web-handoff`), review `docs/releases/v1.3.7.md`, `docs/how-to/web-supervision-schedule.md`, and `docs/how-to/t3-self-rotation-and-cron.md`, then run `node scripts/agent/overwatch.mjs doctor --repo .`, `node scripts/agent/overwatch.mjs audit --repo . --stage all`, `node scripts/agent/overwatch.mjs verify --repo .`, and `node scripts/agent/overwatch.mjs wakeup --repo . --strict`.
4. **Refresh the Web AI supervisor prompt pack (P15 Option A):** prefer the `supervisor-workflows` skill as the primary path and keep saved copies of the 8 lean copy-paste prompts in `orchestrator/workflows/web-supervisor-prompts.md` and re-select the right mode in `docs/how-to/web-supervisor-prompts.md`: Prompts 1-4 are tightened for interactive use, Prompts 5-6 are hardened for `fast/scheduled tier` with the forced 5-field checklist and 1x hourly max / 12-15 wakeup rotation, Prompt 7 is a `high-reasoning tier` deep compliance and omission audit companion, and Prompt 8 handles zero-interference `chore/overwatch-v<ver>` harness upgrades via `verify --skip-hooks`, `audit --stage all --strict`, `doctor --redact-paths --strict`, temp-worktree pruning, and single-flight `drive-code-sync.mjs --check-dedupe --apply`.

## v1.3.6 Upgrade Notes

v1.3.6 is a reliability, Drive sync, and sanitized Skills patch. Apply these checks after upgrading:
1. **Re-sync the four sanitized skill bundles:** replace saved copies of the `SKILL.md` plus `references/` bundles for `orchestrator/skills/project-drive-sync/SKILL.md`, `orchestrator/skills/t3-code-agent/SKILL.md`, `orchestrator/skills/pc-dev-workspace/SKILL.md`, and `orchestrator/skills/web-session-handoff/SKILL.md` so they carry the generic multi-project rules (shared `Projects/_<Shared_Dataset>/` datasets, clean-tree `_DRIVE_SYNC_RECEIPT.json` receipts, atomic `_COMPLETE.json` markers, read-only `rclone dedupe --dedupe-mode list`, 3-way Drive error classification, expanded `VIOLATION` lists, and the context-rotted handoff escape hatch) while keeping all private paths, Drive IDs, remotes, and model choices in local settings only.
2. **Adopt the hardened Drive sync flags:** preview with `node scripts/agent/drive-code-sync.mjs --repo . --remote <remote>:<project>/code --json`; apply clean-tree syncs with `--apply` (`--allow-dirty` only when intentional, `--no-receipt` only when a receipt is deliberately skipped), write bundle markers with `--write-complete <dir>` before uploading `_COMPLETE.json` last, keep `--drive-stop-on-upload-limit` on (avoid `--no-stop-on-upload-limit`), and use `--check-dedupe` for a fail-closed read-only `rclone dedupe --dedupe-mode list --dry-run` preflight. Check `node scripts/agent/overwatch.mjs wakeup --repo . --json` for `report.drive.receipt` freshness warnings (`DRIVE_CODE_STALE_HEAD`, `DRIVE_CODE_RECEIPT_STALE`, `DRIVE_CODE_DIRTY_SYNC`).
3. **Verify runner, safety, control-plane, and UX upgrades:** run `node scripts/agent/overwatch.mjs verify --repo . --skip-hooks` from an isolated `chore/overwatch-v<ver>` temporary worktree when active sessions are running, confirm all 16 T3 core tools (including `fs-git-safety.mjs`, `control-plane.mjs`, `cli-ux.mjs`, `model-resolver.mjs`, `skills-sync.mjs`, and `living-doc-archive.mjs`) are tracked in `.agent-harness.manifest.json`, inspect the new `doctor` detectors (`git-locks`, `config-keys`, `git-hooks`, and `controlCoverage`), confirm Node 24/25 failures keep their ranked diagnostic headline in `trimSnippet()`, and confirm `SCCACHE_DIR` quoted-empty values are reported consistently. Remove the stale placeholder line in `docs/reference/requirements/operator-words.md` if your repository carries it above `P01` (keep all verbatim directives untouched).

## v1.3.5 Upgrade Notes

v1.3.5 adds three deterministic `doctor` hardening detectors. Apply two checks after upgrading:
1. **Run the new detectors:** `node scripts/agent/overwatch.mjs doctor --repo . --redact-paths --json` reports `cron-governance`, `build-cache-env`, and `stale-worktrees`. Findings stay advisory `WARN` with exit `0`; use `doctor --repo . --strict` when a release gate should fail on them, and keep `--redact-paths` for any pasted issue output.
2. **Clean the findings:** remove contradictory `freshSession: true` schedules or `everyMs` values above `1200000` ms, set explicit off-OS-drive absolute `SCCACHE_DIR`/`GRADLE_USER_HOME`/`CARGO_TARGET_DIR`/`GOCACHE` directories and quoted launcher paths, then run `git worktree remove <path>` plus `git worktree prune` for every removable or prunable worktree before starting the next slice.

## v1.3.4 Upgrade Notes

v1.3.4 adds a manual session handoff protocol. Apply these two checks before your next rotation:

1. **Adopt the handoff skill:** save `orchestrator/skills/web-session-handoff/SKILL.md` alongside the three standing Skills, so a wrap-up, handoff, continuation, context-rollover, or fresh-session prompt flushes unsaved decisions, rejected dead ends, and verified research into durable repository or Drive artifacts first, then emits a pointer-only handoff instead of a prose recap.
2. **Replace hand-written handoffs with the generated prompt:** use `node scripts/agent/overwatch.mjs prompt --kind web-handoff`, or add `--brief-out .cache/briefs/web-handoff.md` to emit a `< 500`-char pointer only. The `<= 20` pointer lines, `<= 5` constraints or rejected dead ends with `WHY`, `KNOWN GAP:` lines, Stranger Test, and the `Verified against:` first reply then stay identical across sessions; see [`web-session-handoff.md`](../../orchestrator/workflows/web-session-handoff.md).

## v1.3.3 Upgrade Notes

v1.3.3 changes supervision defaults. Apply these three checks while upgrading, before you resume a schedule:

1. **Replace the bound schedule:** delete or pause any `schedule_task` created with `bindToCurrentThread: true` + `freshSession: true` on the Main Orchestrator, then re-create it on a **Dedicated T3 Cron Supervisor** thread that rediscovers the orchestrator through `t3_thread_list`. Never re-arm the old binding; see [`t3-self-rotation-and-cron.md`](t3-self-rotation-and-cron.md).
2. **Adopt the generated prompts:** switch saved Web AI schedules to `node scripts/agent/overwatch.mjs prompt --kind web-schedule --repo .` and cron threads to `--kind cron-supervisor`, so all three standing skills and the mechanical invariants load on every wakeup instead of a stale hand-written wave prompt. See [`web-supervision-schedule.md`](web-supervision-schedule.md).
3. **Upgrade from an isolated worktree, not a dirty checkout:** adopt and upgrade inside the active `git worktree` so the managed `AGENTS.md` block, `.agent-harness.json`, and `scripts/agent/*` tools match the branch that actually owns the changes. Commit (or stash) first, run `agent-overwatch upgrade --repo .` then `--apply`, and never let two worktrees run `--apply` against the same repository at once.


---

## Prompt 1: Project & Harness Auto-Upgrade Prompt

Copy and paste this prompt directly into **T3 Code**, **OpenCode**, **Claude Code**, **Codex CLI**, **Antigravity**, **Kilo**, or any local coding agent opened in a target repository:

```text
Upgrade this repository's Agent Overwatch harness cleanly to the latest installed version and verify every gate. Do not commit or git push automatically.

1. Resolve the Agent Overwatch CLI and run pre-flight checks:
   - Check `git status --short` and `git branch --show-current`.
   - If this repository is worked from an isolated `git worktree` (`git rev-parse --git-common-dir` differs from `git rev-parse --git-dir`), run the upgrade inside this worktree so the managed block and tool manifest match this branch; commit or stash first, and stop if another worktree is currently running an `--apply` upgrade against the same repository.
   - Locate the CLI: use `agent-overwatch` if available on PATH (or `npx --no-install agent-overwatch`), otherwise use `node <path-to-agent-overwatch>/bin/agent-overwatch.mjs` from the local `agent-overwatch` checkout (if the path is not obvious, ask before proceeding).
   - Print the resolved CLI version via `--version`.
   - Stop and report if the working tree has unrelated dirty changes overlapping managed files (`scripts/agent/*`, `AGENTS.md`, `.agent-harness.json`, or `.agent-harness.manifest.json`).

2. Preview first, then apply safely:
   - Run a dry-run upgrade: `agent-overwatch upgrade --repo .` (or `node <path-to-agent-overwatch>/bin/agent-overwatch.mjs upgrade --repo .`).
   - Inspect every planned create/update/skip and any SHA-256 manifest conflicts. Upgrade output reports `upstreamShaParity`; a clean upgrade with `0` conflicts and `100%` upstream SHA parity is marked with the `manifest-clean` verify tier (`Verify tier: manifest-clean`), and its post-apply `verify` includes a `manifest-clean` PASS check (not emitted when conflicts or parity mismatches exist).
   - Apply the upgrade: `agent-overwatch upgrade --repo . --apply` (same CLI path).
   - Conflict rule: only use `--force` if managed core tool files drifted without intentional repo-specific edits. If any managed tool file contains intentional local patches, do NOT overwrite blindly -- stop and report the exact diff so I can approve or port the patch first.

3. Audit AGENTS.md, local agent docs, and repository config:
   - Verify the `<!-- overwatch:managed:start ... -->` ... `<!-- overwatch:managed:end -->` block in `AGENTS.md` updated to the new version and confirm zero project-owned rules outside the markers were lost or duplicated.
   - Inspect any repo-local `SKILL.md` or agent workflow docs for stale pre-upgrade command references (for example, add `node scripts/agent/overwatch.mjs audit --repo . --stage all` alongside `verify` where appropriate).
   - Verify all existing `.agent-harness.json` settings (`cockpit`, `t3`, `privacyAllow`, `verifyHooks`, `forbiddenHarnessTerms`, `privacy`, `audit`, `requirements`, `hardcodeAudit`, `diataxisEnforce`, etc.) were preserved without destructive overwrites.

4. Run post-upgrade verification gates:
   - `node scripts/agent/overwatch.mjs doctor --repo .`
   - `node scripts/agent/overwatch.mjs audit --repo . --stage all`
   - `node scripts/agent/overwatch.mjs verify --repo .` (standalone verify runs standard checks; `manifest-clean` appears only in `agent-overwatch upgrade` / `overwatch.mjs upgrade` output when the upgrade had `0` conflicts and `100%` upstream SHA parity)
   - `node scripts/agent/overwatch.mjs wakeup --repo . --strict`

5. Report back concisely:
   - Upgraded `agent-overwatch` version and target branch.
   - `git diff --stat`.
   - Exact PASS/WARN/FAIL status for `doctor`, `audit`, `verify`, and `wakeup --strict`.
   - Any newly surfaced findings (privacy, hardcodes, Diataxis, doc links, or local conflicts) with recommended fixes.
   - Leave changes uncommitted and unpushed until I approve.
```

---

## Prompt 2: Web AI Orchestrator Auto-Upgrade Prompt

Copy and paste this prompt into **Gemini Web**, **Claude Web**, **ChatGPT Web**, or another Web AI platform (works both with and without MCP / T3 Code / local bridge connected):

```text
Upgrade my Web AI orchestrator skills to match the latest `agent-overwatch` release, and optionally upgrade my target project repositories. Never write my private local settings into any public repository, and never git push automatically.

1. Read the latest upstream orchestrator templates from `agent-overwatch` (via connected repo/MCP or the repository URL/files I provide):
   - `orchestrator/README.md`
   - `orchestrator/skills/pc-dev-workspace/SKILL.md`
   - `orchestrator/skills/t3-code-agent/SKILL.md`
   - `orchestrator/skills/project-drive-sync/SKILL.md`
   - (Include `orchestrator/skills/opencode-agent/SKILL.md` and `orchestrator/skills/antigravity-agent/SKILL.md` only if I use those non-T3 harnesses.)
   - `orchestrator/workflows/scheduled-wakeup.md` (Primary Web Supervision Schedule prompt + Dedicated T3 Cron Supervisor arming steps + legacy checklist)
   - `orchestrator/workflows/web-custom-instructions.md` (Drop-in vendor-neutral 3-rule Web AI custom instructions block)
   - `orchestrator/skills/web-session-handoff/SKILL.md` (Two-artifact manual session handoff: flush durable state first, then a `<= 20`-line pointer-only continuation prompt with Stranger Test and incoming live verification)
   - `orchestrator/workflows/web-session-handoff.md` (Drop-in handoff template matching `overwatch.mjs prompt --kind web-handoff`)
   - `orchestrator/skills/supervisor-workflows/SKILL.md` and its `references/` (primary semantic router for supervisor workflows; `web-session-handoff` handles session handoffs and 12-15 wakeup rollovers)
   - `orchestrator/skills/*/references/` (progressive-disclosure deep references paired with each skill bundle)
   - `orchestrator/workflows/web-supervisor-prompts.md` (8 lean copy-paste Web AI prompts covering pre-live audit kickoff, standard/quick checks, lean handoffs, fast/scheduled-tier hardened operator-gated and unattended 5-field schedules, high-reasoning deep compliance & omission audit, and zero-interference `chore/overwatch-v<ver>` harness upgrades)
   - `orchestrator/workflows/recovery-playbooks.md` (including the missed-rotation / hijacked-thread / orphaned-schedule scenario)
   - `docs/how-to/web-supervision-schedule.md` and `docs/how-to/t3-self-rotation-and-cron.md`

2. Diff and update my saved Skills / instructions (Claude Projects, Custom GPT Instructions, or Gems):
   - Compare the upstream templates against my currently saved skill instructions and highlight what changed (new commands such as `overwatch.mjs audit --stage all`, updated safety/invariants/performance/UI-UX/Diataxis rules, or deprecations). For v1.3.3 specifically, call out the Dedicated T3 Cron Supervisor that replaces every `bindToCurrentThread: true` + `freshSession: true` schedule on the Main Orchestrator, the mechanical rotation cutoffs (`>= 150` minutes / `>= 800` items / `>= 30` runs / `~200K` tokens), the explicit `modelSelection` gate, the `25 min` stall watchdog, the `2-4` parallel worktree floor, the independent high-reasoning adversarial verifier stack, and the generic `overwatch.mjs prompt --kind <web-schedule|web-instructions|web-handoff|cron-supervisor|orchestrator-goal|worker-slice|adversarial-verifier>` surface. For v1.3.4 specifically, call out the pointer-only `web-handoff` manual session handoff prompt: flush durable state before drafting, keep the continuation at `<= 20` pointer lines with `<= 5` constraints or rejected dead ends and `WHY`, state `KNOWN GAP:` lines explicitly, and have the incoming session verify live evidence and open with `Verified against:` before it stops. For v1.3.6 specifically, call out the sanitized multi-project rules across the 4 core T3/Web bundles (clean-tree `_DRIVE_SYNC_RECEIPT.json` receipts, atomic `_COMPLETE.json` bundle markers, read-only `rclone dedupe --dedupe-mode list`, 3-way Drive error classification, zero-interference temp-worktree upgrades), the 8 lean Web AI supervisor prompts in `orchestrator/workflows/web-supervisor-prompts.md`, and the new P12 `doctor`/`audit`/`session-record` hardening (`git-locks`, `config-keys`, `git-hooks`, `controlCoverage`, MAST thrash/oscillation gates). For v1.3.7 specifically, call out early auto-compaction rotation (`SESSION_COMPACTED`), stale `t3_queue` callback drain before `settle` (`STALE_QUEUE_CALLBACKS`), the forced 5-field scheduled wakeup checklist (`QUEUE_CLEANUP`, `DRIVE_RECEIPT`, `ORCHESTRATOR_GATE`, `STALL_&_PARALLEL`, `EXTERNAL_SEARCH`/`NO_NEW_WAVE_DELTA`), 1x hourly max cadence with 12-15 wakeup `web-handoff` rotation, `RESEARCH_EVIDENCE`/`RESEARCH_NEEDED:` plus before/after performance measurements on worker slices, the three verifier gates (Omission Audit, Wiring & Default-Path Check, Fresh-Artifact Check), Provider-Blip Hysteresis, strict Thin-Coordinator enforcement, and the P15 Option A 8-prompt Web AI supervisor pack (`orchestrator/workflows/web-supervisor-prompts.md`) upgrading the v1.3.6 Web AI prompt pack to 8 prompts with tightened Prompts 1-4, fast/scheduled-tier 5-field Prompts 5-6, high-reasoning deep compliance & omission audit Prompt 7, and zero-interference `chore/overwatch-v<ver>` harness upgrade Prompt 8. For v1.3.8 specifically, call out `supervisor-workflows` (the primary semantic router with seven semantic `references/` playbooks), P17 progressive-disclosure skill bundles (`SKILL.md` + owned `references/`), generic `Skills` terminology and version-neutral `agent-harness` gates, the living-doc anti-bloat guard (`audit.maxLivingDocBytes` / `audit.livingDocs`), Drive receipt `schemaVersion: 1` migration, the `manifest-clean` upgrade verify tier, and the prompt-steering and queue-hygiene defaults: steer active timer-loop thread(s) and the active main session with `t3_thread_send` explicit `mode: "steer"` (default `mode: "steer"`) so messages land in the active turn instead of sitting behind timer wakeups (`queue`/`restart` only when intentionally queueing or restarting; never `mode: "steer"` for initial `t3_thread_launch`/worker launches), and before `settle`/archiving/rotating inspect `t3_queue` entries (message + `targetRunId`) to safely cancel ONLY verified handled-callback/stale/duplicate callbacks (never blind-cancel all queued entries or cancel live/unhandled/mid-flight work), promote still-needed follow-ups to the live successor, keep `STALE_QUEUE_CALLBACKS` / `queuedStaleCount` telemetry, and clear via `session-record --queued-stale 0` only after a genuine drain with evidence in `_handoff/HANDOFF.md`.
   - Produce (or directly apply, if this platform allows editing saved skills) the updated skill files while STRICTLY preserving my private local settings:
     * Local workstation paths and checkout directories
     * Personal model/provider routing preferences
     * Real cloud / Google Drive folder IDs and sync targets
     * Local MCP connector / bridge names and endpoints
   - Never copy any of those private settings into any tracked file or public repository.

3. Handle target project repositories based on available tools:
   - If T3 Code MCP (or another coding orchestrator bridge) IS connected:
     * If I have not named the target repositories/branches yet, ask which repositories and branches to upgrade before dispatching.
     * Once named, dispatch the Project & Harness Auto-Upgrade workflow (pre-flight git status/branch/version -> dry-run `upgrade` -> safe `--apply` without blindly overwriting intentional local patches -> `AGENTS.md` managed-block + `.agent-harness.json` preservation check -> `doctor`, `audit --stage all`, `verify`, `wakeup --strict` -> report `git diff --stat` without pushing) across those repositories (in parallel for distinct repositories, strictly one writer per repo/worktree).
     * Return a single consolidated table summarizing each repository's branch, upgraded version, gate statuses, conflicts, and newly surfaced findings.
   - If NO MCP / orchestrator is connected:
     * Output the ready-to-paste updated skill blocks/diffs for each Skill I maintain.
     * Output the exact copy-paste CLI commands and local coding-agent upgrade prompt I can run in each target repository.
   - When the repository's active work lives in an isolated `git worktree`, run the upgrade inside that worktree so the managed `AGENTS.md` block, `.agent-harness.json`, and installed `scripts/agent/*` tools match the branch that owns the changes. Commit or stash first, never run two `--apply` upgrades against one repository at the same time, and delete or pause the old `bindToCurrentThread: true` schedule before re-arming it on the Dedicated Cron Supervisor.
```

---

## Related Guides

- [Quickstart: Onboard a New or Existing Repository](../tutorials/quickstart.md)
- [Schedule Generic Web Supervision Wakeups](web-supervision-schedule.md)
- [Set Up a Dedicated T3 Cron Supervisor and Mechanical Self-Rotation](t3-self-rotation-and-cron.md)
- [Supervise Local Coding Harnesses from a Web AI](supervise-from-web-ai.md)
- [CLI Tools & Exit Codes Reference](../reference/cli-tools.md)
