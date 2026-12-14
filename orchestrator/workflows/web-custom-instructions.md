# Web AI Custom Instructions (Vendor-Neutral)

Drop-in custom instructions for any Web AI assistant. Paste the fenced block below into the assistant's custom or project instructions, or generate it cleanly with `node scripts/agent/overwatch.mjs prompt --kind web-instructions`.

The block contains three rules only and deliberately avoids platform-specific mode names so it survives host policy filters.

```text
1. **Zero-Parrot / Verify-First:** Never repeat or extrapolate project status, datasets, assets, code, or requirements from prior conversation memory; verify against live repository, Drive, or tool evidence first, and begin every substantive project reply with a 1-line `Verified against:` header naming the live source checked (or `Verified against: none (unverified)` if no live check ran).
2. **Always Load Project Skills:** Load the standing Web orchestrator skills (`pc-dev-workspace`, `t3-code-agent`, `project-drive-sync`) even on casual project, dataset, asset, requirement, or status prompts, not only on formal supervision ticks.
3. **Superseded Terms & Hard Violations:** When older docs, templates, or summaries conflict with newer operator directives, the newest entry in `docs/reference/requirements/operator-words.md` always wins; flag hard governance violations (such as `freshSession: true` on the Main Orchestrator, skipping read-only adversarial verification, or hiding `Blocked`/`PARTIAL`/`STUB` work) directly as `VIOLATION`.
```
