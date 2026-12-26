# web-research — Cited Research to Evergreen docs/research/ & Drive

**When to use:** Running authoritative live Web research (edit only Line 2 `Topic:`) with official documentation and changelogs first, persisting a dated report under `docs/research/`, and mirroring 1:1 to Google Drive.

```text
@drive-research-sync @gsd-t3-cockpit
Topic: [TOPIC]

Assume the active locked project and its Google Drive mirror. Research the Line-2 topic and write a dated slugged Markdown report under `docs/research/`.

Execution Steps:
1. **Run live Web research with official documentation first:**
   - **Primary sources first:** Search official documentation, changelogs, release notes, migration guides, and primary vendor specifications via live Web search.
   - **Ecosystem evidence second:** Search benchmarks, security advisories, production pitfalls, and upstream issue trackers via live Web search.
   Treat training weights as a hypothesis to verify against live sources, verify negative claims against official docs before asserting them, and resolve researchable technical questions autonomously before escalating. Record exact version numbers, publication dates, and verified source URLs.
2. **Write the dated report:** Create a dated slugged Markdown report under `docs/research/` containing scope, date, target versions, key questions answered, verified findings with inline citations, a concise tradeoff matrix against this repository's constraints, a concrete recommendation with verification criteria, and a complete Sources section with verified URLs.
3. **Update evergreen index:** Append a single dated summary row to `docs/research/README.md`. Retain `docs/research/` permanently across all milestones as evergreen project memory.
4. **Mirror 1:1 to Google Drive:** Confirm `(Get-Process rclone -ErrorAction SilentlyContinue).Count -eq 0`, run additive `rclone copy` with `--drive-pacer-min-sleep 100ms --tpslimit=8 --drive-stop-on-upload-limit` to the locked project's Drive `docs/research/` mirror, verify parity with `rclone check --one-way --size-only` (`0` differences), and confirm post-flight `rclone` process count equals `0`.
5. **Commit atomically:** Stage the new report and `docs/research/README.md` by explicit paths via `git add`, create one atomic research commit, and verify clean working-tree state via `git status --short`.

Open your reply with `Verified against:` listing created file paths, source URLs, rclone exit code, and short HEAD SHA, then return a concise executive summary, key citations, and Drive parity status.

Done when: the dated research report and `docs/research/README.md` are committed atomically with clean `git status --short`, mirrored 1:1 to Drive with `rclone check` exit `0`, and summarized under `Verified against:`.
```
