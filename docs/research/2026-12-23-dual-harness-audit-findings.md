# Forensic Audit Findings: `2026-12-23` Dual-Project Supervision Transcripts

- **Date (UTC):** `2026-12-24` (source bundle: `results/2026-12-23-dual-harness-task-audit-Removed-agent-overwatch/`)
- **Corpus Audited:** `2` full supervision transcripts (`157` total turns: `67` real human turns + `90` `Allow`-only turns)
  - Project A (`01_11C`): `360 KB`, `106` turns (`40` human + `66` Allow)
  - Project B (`02_07C`): `226 KB`, `51` turns (`27` human + `24` Allow)

---

## 1. Quantitative Scorecard (`2026-12-23`)

| Metric | Project A (`01_11C`) | Project B (`02_07C`) | Assessment |
| --- | :---: | :---: | --- |
| **`Allow`-only turn overhead** | **`62.3%`** (`66/106`, max streak `15x`) | **`47.1%`** (`24/51`, max streak `13x`) | Critical UX friction (`57.3%` overall) caused by unbatched sequential tool calls |
| **`Verified against:` opening** | `41/42` (`98%`) | `27/27` (`100%`) | Strong live-grounding discipline |
| **Explicit `What remains unverified`** | `36/40` human turns | `13/27` human turns | Strong fail-closed honesty |
| **Live `VIOLATION` detection** | `8` turns | `10` turns | Actively caught real operational & code-hygiene breaches |
| **`Mode 1/2` / `Always allow` baggage** | `0` hits | `0` hits | Prompt-kit cleanup held cleanly |
| **Verified `rclone check` receipts** | `17` checks, `0` overwritten `results/` | `5` checks, `0` overwritten `results/` | Single-flight Drive hygiene held |

---

## 2. Six Failure Modes Identified

1. **Severe `Allow`-click friction (`57.3%` of turns):** Sequential `write_file` -> `run_command` -> `t3_thread_send` chains created `9x–15x` uninterrupted approval streaks on single prompts.
2. **Deferred mid-chat verbatim logging:** Supervisors reliably logged directives during AFK handoffs and chat rotations, but missed casual mid-chat directives until reminded (`6` prompts backfilled at once on Project A `T101`; unrecorded visual-design rules on Project B `T30–T31` caused rotated sessions to regress).
3. **Unforced supervisor rule errors:**
   - Premature config claim on Project A (`T99` -> retracted `T100`) because live config was not read before diagnosing slow runs.
   - Self-inflicted `> 4,000`-char `/goal ` launch errors (`4,126–4,13x` chars on Project B `T22`).
   - Legacy syntax leak (`slashCommand;goal` on Project B `T25`) and lingering internal-ID branch names from older waves.
4. **Idle compute & missing high-reasoning reviewer when AFK cron paused:** Operators had to ping repeatedly (`T64–T66`, `T72`, `T96` on Project A; `T03`, `T47` on Project B) when pausing AFK cron left zero active high-reasoning auditor lanes or idle secondary hosts.
5. **Open-ended visual/GUI loop degradation:** Project B's external visual-scene lane degraded across `7` turns without persisted design rules or early visual sign-off, ending in manual operator takeover.
6. **Non-progress `docs/` drift & `17–21 KB` replies:** While `docs/progress/` stayed clean, general `docs/` accumulated contradictions under rapid commits, and `17–21 KB` full-inventory replies accelerated Web chat context growth.

---

## 3. Four Actionable Controls Derived From `2026-12-23`

1. Collapse multi-step local operations into one self-contained script execution + one parallel batch of T3 calls per turn.
2. Record mid-chat operator directives, constraints, and rejections via `record-prompt.mjs` **in the same turn** rather than deferring to handoff.
3. Preserve an explicit high-reasoning visual/skeptical auditor lane when pausing recurring AFK schedules in interactive mode.
4. Enforce a pre-launch character-count check well below `4,000` chars, read live config before diagnosing defaults/performance, and keep routine supervisor replies concise (`<= 6 KB`).
