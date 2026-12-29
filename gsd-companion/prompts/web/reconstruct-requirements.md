# reconstruct-requirements — Reconcile Verbatim Operator Directives & Specs

**When to use:** Cross-checking active `operator-words*.md` shards against `.planning/REQUIREMENTS.md` and live codebase reality to catch silently dropped or unverified directives (edit Line 2).

```text
@LocalPC @supervising-cockpit @syncing-drive-research
Scope: [ALL_SHARDS_OR_WORKSTREAM]

Assume the locked project and follow `supervising-cockpit` and `syncing-drive-research`. Reconcile active verbatim operator directives across Line-2 Scope against live code and `.planning/` state.

Run 1 compound read-only check inspecting:
1. Active `docs/reference/requirements/operator-words*.md` shards (`< 14 KB`, ignoring manual archive folders) vs `.planning/{REQUIREMENTS.md,ROADMAP.md,STATE.md}`.
2. `VERIFICATION.md` receipts (`status` + `covered_digest`), `docs/how-to/testing-and-verification/operator-word-verification-methods.md`, and live code/tests proving each directive on current `HEAD`.
3. Any silently dropped directive, contradicted default, unrequested blocking startup gate, or stale checked-off item lacking current-`HEAD` proof.

Open with `Verified against:` (shard paths, short `HEAD` SHA). List dropped, contradicted, or unverified directives BEFORE verified items, and recommend local GSD reconciliation (`/gsd-spec-phase`, `/gsd-quick --validate`, or `/gsd-phase`).

Done when: every active directive is reconciled against live code and `.planning/` with concrete GSD next steps under `Verified against:`.
```
