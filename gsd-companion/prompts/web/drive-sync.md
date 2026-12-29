# drive-sync — GSD-Aligned Google Drive Mirror & Parity Check

**When to use:** Running a single-flight additive Google Drive mirror with `3x` bounded backoff retry on contention, Full Project Drive Mirror Parity (`INDEX.md`, `planning/`, `docs/`, `results/e2e-media/`, release `data/`), Drive case-collision/duplicate hygiene check, and `rclone check --one-way --size-only` (`0` diffs) verification (edit only Line 2).

```text
@drive-research-sync
Scope: [DOCS_RESEARCH_REQUIREMENTS_OR_ALL]

Assume the active locked project and follow the bundled Drive sync skill (`references/rclone-sync-protocol.md` for pacing flags, excludes, case-collision commands, and cross-platform scripts) and `Drive _AI/gdrive-project-schema.md` for the Line-2 scope. Batch transfers and parity checks cleanly; emit an exact mutation ledger on any tool-call cap.

Single-Flight Bounded-Retry Additive & Case-Collision Procedure:
1. **Pre-flight contention check (`3x` bounded backoff retry):** Count active `rclone` processes before transferring. When another `rclone` process is active, wait with up to **`3` bounded backoff retries (`10s`, `20s`, `40s`)**. If contention persists after all `3` retries, exit non-zero, emit an explicit contention warning, and report `DEFERRED_CONTENTION` immediately (zero silent skips and zero false completion claims).
2. **Full Project Drive Mirror Parity (additive copy with skill pacing & excludes):** Run strictly additive `rclone copy` using the skill's Drive pacing flags and standard security/scratch/memo excludes (protecting `.env*`, keys, `node_modules/**`, `.cache/**`, plus `/decisions/**` and `/releases/**` on code-side doc syncs):
   - Mirror `.planning/` -> Drive `planning/` when scope includes `planning` or `all`.
   - Mirror `docs/reference/requirements/` (active `< 14 KB` `operator-words*.md` shards + operator-explicit-only `operator-words-archive/`) -> Drive `docs/reference/requirements/` when scope includes `requirements` or `all`.
   - Mirror evergreen `docs/research/` -> Drive `docs/research/` when scope includes `research`, `docs`, or `all`.
   - Mirror verified E2E media and benchmark bundles from `.cache/e2e-media/` into Drive `results/e2e-media/` (or `results/`) copying all payload files first and `_COMPLETE.json` strictly LAST as the atomic readiness marker; on release bumps also mirror release `INDEX.md` and current release tarball under `data/`.
3. **Refresh `INDEX.md`, run case-collision hygiene check & verify `0` diffs:** Update Drive `INDEX.md` (`<= 40` lines: branch, short HEAD SHA, milestone, release version, UTC timestamp), run `rclone check --one-way --size-only` on every copied local-to-Drive pair confirming `0` diffs (exit `0`), run read-only `rclone lsf --dirs-only` across remote `_AI/` and `{project}/` to detect any case-variant or retired duplicate roots and surface them explicitly for operator archive approval (keeping sync strictly additive), and confirm post-flight active `rclone` count equals `0`.

Open your reply with `Verified against:` listing local and remote paths, retry count, `rclone copy`/`check` exit codes, case-collision check output, post-flight `rclone` count, and short HEAD SHA, then report copied planes, file counts, `_COMPLETE.json` status, any duplicate roots awaiting operator archive approval, or `DEFERRED_CONTENTION`.

Done when: single-flight bounded-retry (`10s`/`20s`/`40s`) copy completes (or warns `DEFERRED_CONTENTION`), every synced plane passes `rclone check --one-way --size-only` (`0` diffs), `_COMPLETE.json` lands last for `results/`, case-collision check runs, post-flight `rclone` count is `0`, and results appear under `Verified against:`.
```
