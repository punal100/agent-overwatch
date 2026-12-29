# Architecture

## Three Domain Planes

1. **`gsd-companion/` (Canonical `@opengsd/gsd-core` Companion Kit):** Sole canonical source of truth for downstream project starter `templates/` (incl. `templates/testing-and-verification/` and opt-in `templates/profiles/`), proactive standalone gerund `skills/` (`supervising-cockpit`, `auditing-visual-ui`, `syncing-drive-research`) with 1-hop `references/`, non-`gsd-` plural `local-skills/` bundles (`orchestrating-gsd` with `10` individual `references/goals/*.md`, `verifying-live-ui`, `improving-autonomously`), two-surface compiled `prompts/` (`prompts/web/`, `prompts/t3/`), `docs/gdrive-project-schema.md`, positive repo-local `docs/authoring-guide.md`, and deterministic `25`-check compiler/auditor `scripts/build-and-check.mjs`.
2. **`orchestrator/` (Tool-Agnostic Web Supervisor Plane):** Standalone `skills/` and `workflows/` kept free of repository CLI coupling (`agent-overwatch`, `overwatch.mjs`, `agent-harness`).
3. **`harness/` + `installer/` + `bin/` (Zero-Dependency PC Harness Plane):** Cross-platform CLI tools (`harness/tools/`), agents, adapters, global role `skills/`, starter `templates/`, and `bin/agent-overwatch.mjs` installer/lifecycle CLI.

## Governance & Documentation Planes

- **`docs/reference/`:** Authoritative maintainer governance: [`maintainer-coding-standard.md`](../../docs/reference/maintainer-coding-standard.md), [`cause-effect-and-operator-words-matrix.md`](../../docs/reference/cause-effect-and-operator-words-matrix.md), [`operator-words-compliance-ledger.md`](../../docs/reference/operator-words-compliance-ledger.md), active verbatim [`requirements/operator-words*.md`](../../docs/reference/requirements/operator-words.md) shards, CLI specs, and config reference.
- **`docs/research/`:** Evergreen empirical studies and forensic post-mortems mirrored 1:1 to Google Drive `Projects/agent-overwatch/docs/research/`.
- **Live Drive `_AI/` vs `Projects/agent-overwatch/` (`P60`, `P63`):** Live Drive `_AI/` holds only `Skills/`, `Prompts/`, `Templates/`, `Local-Skills/`, and `gdrive-project-schema.md`; all `_archive/`, `docs/authoring-guide.md`, maintainer `README.md`, and dev/research/operator-words live strictly in `Projects/agent-overwatch/`.
- **`.planning/`:** Native `@opengsd/gsd-core` host-repo planning state tracked in git and excluded from published npm packages (`package.json` `files`).
