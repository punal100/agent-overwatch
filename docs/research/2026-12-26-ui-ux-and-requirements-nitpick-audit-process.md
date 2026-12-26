# UI/UX + Requirements Audit — Reusable Process

A portable method for auditing a product's UI/UX **and** the written UI/UX requirements when you already have screenshots (no live browser needed). Distilled from a real audit that produced 131 findings, a 28-item backlog, a fix for every finding, and 10 layout proposals.

**Core idea:** audit three things against each other — *what was asked* (requirements + operator quotes), *what exists* (screenshots + a little source), and *what is claimed* (trackers, "done" checkmarks, proof reports). Most valuable findings come from the **disagreements** between them.

---

## 0. What you need

| Input | Why |
| --- | --- |
| Screenshot / proof bundles (any state, any theme, any viewport) | The "what exists" evidence |
| Written requirements + the owner's verbatim quotes | The "what was asked" source |
| Tracker/status files with done/open marks | The "what is claimed" source |
| Any prior audit or reviewer ledger | Avoid duplicating; mark `KNOWN` vs `NEW` |
| Read-only access to the source (grep only) | Confirm facts a still image can't (labels, brand strings, theme logic) |
| An image viewer that can open PNGs, plus a crop/zoom tool (PowerShell `System.Drawing`, PIL, ImageMagick) | To verify disputed pixels |

Rules I followed: **read-only** on product code and trackers; keep the report in a docs folder; do not put local paths, IPs, ports, hostnames or tool/model names in tracked docs; run the repo's privacy/docs gates on the finished report.

---

## 1. Phase plan (what I did, in order)

1. **Scope + inventory** (10 %)
   - List docs folders and the evidence cache; count images per bundle; group bundles by date/HEAD.
   - Identify the *latest* evidence per screen (see §3 freshness).
2. **Read the requirement set** (25 %)
   - Active spec first, archives only when cited.
   - Extract rule rows (ID, text, numeric thresholds) with a grep that prints truncated lines; read full text only for rules you will test.
   - Read the owner's verbatim quotes for UI/UX — they outrank written rows.
   - Read trackers (requirements, status, todo, checklist) for what is claimed done/open.
3. **Read prior audits/ledgers** (5 %) — to know what is already known and what blind spots the existing reviewer has.
4. **Look at the screens** (30 %)
   - Open full-frame images in batches (6–8 per turn).
   - Cover **every section/route once** in the freshest state, then sample other themes/viewports for the riskiest views.
   - Keep a running scratch list of observations per image (see §2 checklist).
5. **Verify disputed pixels** (5 %) — crop + 2–4× nearest-neighbour zoom for anything you intend to call out as P0/P1 (clipping, blank icons, contrast).
6. **Spot-check the source** (5 %) — grep the exact string, class or setting behind a visual (brand text, theme toggle, a CSS inventory, a label that should have been renamed).
7. **Cross-check** (10 %) — compare screens ↔ rows ↔ trackers; build the traceability table.
8. **Write the report** (10 %) — five-to-six short files, not one monolith (§6).
9. **Verify the report** — run privacy/doc gates, recount severities by script, check every finding ID cited elsewhere exists.
10. **Propose fixes** (follow-up) — one fix per finding, design-level proposals for the top items (§5).

---

## 2. Nitpicking methods (the actual techniques)

Do **all** of these per screen. Each one found real defects.

### 2.1 Region and budget measurements
- Estimate the **pixel rectangle of the primary surface** (video, canvas, 3D view) and divide by the viewport. Compare to the spec share. (Found a live video at 32 % of height when the spec said ≥ 55 %.)
- Add up the **height of all chrome** (nav, toolbars, strips, status bar). Count **toolbar rows**.
- Count **top-bar controls** and distinct "readiness/guide/help" mechanisms. Overlap = finding.
- Measure **dead areas**: any pane > ~15 % of the screen with no content and no action.

### 2.2 Text and truncation
- Look for `…`, mid-word wraps, hyphen splits, labels that wrap to 2–4 lines in a rail, names cut to ≤ 8 chars.
- Count paragraphs under headings (wall-of-text), sentences in modals.
- Search for **implementation vocabulary** in operator copy (library names, model names, "CLI", "pinhole", internal stage names).
- Check **casing styles** (sentence / Title / ALL CAPS) and **date/number/unit formats** — list every variant you see.
- Check **monospace misuse** (prose set in mono).

### 2.3 State and affordance
- Is **disabled distinguishable from enabled**? from ghost?
- Can you tell **status pills from buttons** (same height/radius/weight)?
- **Duplicate controls/labels** in one region (e.g., the same primary action twice, `Refresh` ×3, a state pill and a button with the same words).
- **Contradictory state** on one screen (header says FAIL, row says NO VERDICT; all stages Done while guidance says "not enough data").
- **Permanent alarm colours** (red/amber that are always lit → ignored).
- **Primary action discoverability**: is the finishing CTA visible without scrolling? Hidden behind a scroller/overflow = finding.

### 2.4 Accessibility by looking
- **Selected / disabled / hover rows** contrast (the common blind spot): estimate with relative-luminance maths (`(L1+0.05)/(L2+0.05)`).
- **High-contrast / forced-colors:** icon-only buttons rendered blank; chevrons gone; text mapped to a "disabled" system colour.
- **Target sizes:** native spinner arrows ≈ 10 px vs a 24 px floor.
- **Text floor:** chart axis text below the minimum size.
- **Accessible name vs visible label** (read the code): visible "Dark" but accessible name "Switch to Light theme".

### 2.5 Data and chart sanity
- Axis ranges that cannot exist (rate axis to 112 %), missing ticks (`4, 3, 1, 0`), truncated axis labels, oversized titles inside charts.
- Fixtures that are **too perfect** (perfect class separation, p = 1.0, RMS = 0.0000 next to a non-zero offset) — they hide bugs and flatter verdicts.
- **Inconsistent fixture values across screenshots** (thresholds differing) → can't diff regressions.

### 2.6 Consistency across sections
- Left-rail heading alignment, button styles, chip styles, modal widths/scrims, close-control counts, unit systems per section, brand names (three different product names in one session).

### 2.7 Reference-target comparison
- If an approved target image exists, lay the current UI against it element by element (toolbar vocabulary, table columns, button placement). Vocabulary drift is a cheap, reliable finding.

### 2.8 The "state-of-evidence" nitpicks (proof integrity)
- **Viewport census:** script the pixel size of every PNG; list sizes. (373 images, only one primary size, zero at the declared primary viewport.)
- **Coverage matrix:** section × theme × viewport; mark empty cells.
- **Freshness:** compare image mtime to the commit that "closed" the row. Defects in images older than the fix are `re-verify`, not facts. (Avoided false positives, e.g. a stacked axis control that had since been fixed.)
- **Harness composites:** screens that are component galleries (page chrome shows a build hash) don't prove integration.
- **Probe blind spots:** ask what each automated probe *cannot* see (it checked text buttons; the blank icon button wasn't text).
- **Closed rows vs evidence:** for every checked-off UI row, find one image that contradicts or fails to support it.

---

## 3. Evidence discipline

- **Tag every finding** with the bundle and view (`W2C-03`) and a **status**: `NEW`, `KNOWN` (already in a prior ledger), `UNVERIFIED` (stills can't prove), `re-verify` (older evidence).
- **Credit what's good** — a short list per section; it keeps the audit credible and tells the team what not to break.
- **State limits honestly:** how many images opened vs exist; which themes were sampled; what stills can't show (tooltips, keyboard, behaviour).
- **Escalate only after verification:** a finding becomes P0/P1 only when a crop, a measurement or a source line backs it.
- **Never mix** "what I saw" and "what I infer" in one sentence; infer in the *Why/Rule* column.

---

## 4. Auditing the requirements themselves

Treat the requirement set like code under review. Checks that found issues:

| Check | Question | Typical finding |
| --- | --- | --- |
| Topology | Where does each normative rule live? | Same rule in 12 files; no single contract |
| Supersession | Are retired rules still normative in place? | "Today the sections are…" left in live rows |
| Numeric conflicts | Same property, different numbers? | Nav 48 vs 44 px vs measured 38 px |
| Checkability | Does each row have a binary oracle? | "Polished", "calm", "non-POC" |
| Granularity | Does one row bundle many clauses? | One row with ~16 testable parts blocks partial closure |
| Tension | Do two rules pull opposite ways without a tie-break? | "collapse by default" vs "nothing buried" |
| Gaps | What does the UI need that no rule defines? | Empty states, min-height behaviour, units, date formats, modal policy, shortcuts |
| Pollution | Are bug-fix notes mixed into the design spec? | Engineering patch notes inside the visual-system file |
| Currency | When was each doc last synced vs HEAD? | "Synced to <old sha>" |
| Design source | Can an outsider verify "1:1"? | Targets exist for 1 of 7 sections; others live outside the repo |
| Closed vs evidence | Is each `[x]` supported by current images? | Closed branding row contradicted by a visible acronym |
| Owner-quote coverage | Is each verbatim UI complaint encoded as a testable rule? | "Looks like POC" had no oracle |

Output: structural findings table, gap table, currency table, and an **operator-direction → rule → verdict** table.

---

## 5. How I came up with solutions

Solutions were **derived, not brainstormed**, with a fixed recipe:

1. **State the failing constraint as a number** (e.g., stage height 32 % vs ≥ 55 %).
2. **Find the root cause category**: layout priority, component default, token/theme mapping, copy, requirement ambiguity, or evidence gap.
3. **Fix the cause, not the instance**: one shared component/token fixes N screens (EmptyState, status-chip taxonomy, icon `currentColor`, format service).
4. **Write a binary oracle** for each fix — a DOM/pixel assertion a test can run (`stage.clientHeight / column.clientHeight ≥ 0.55`; `0 text nodes == "<INTERNAL_ACRONYM>"`; `every empty state has exactly one primary button`).
5. **Budget it:** for layout fixes, produce a pixel budget table at the two most constrained viewports; if the numbers don't sum, the design is wrong.
6. **Resolve rule conflicts by editing the rule**, not silently deviating (propose "nav = 40 px; status bar = 24 px" and say which row changes).
7. **Prefer deterministic gates over reviewer vigilance:** convert every nitpick technique in §2 into an automated check (truncation census, region-share, contrast sweep over *effective* backgrounds, target-size sweep, icon-visibility probe, duplicate-label census, empty-state census, copy lints, proof-matrix completeness).
8. **Prioritise by operator impact, not effort:** Tier 0 = operator can't do the job or evidence is blind; Tier 1 = visible requirement violations on first use; Tier 2 = craft/consistency; Tier 3 = docs/requirements hygiene.
9. **Size and map:** effort S/M/L and link to an existing work folder; add design proposals (ASCII wireframe + state table + oracle) for P0 and top P1s.
10. **Completeness check by script:** extract all finding IDs and assert each appears in the fix table (131/131).

---

## 6. Report structure that worked

```
audit-<date>/
  README.md                       verdict, counts, top-12 defects, method + limits, evidence legend, proof-integrity findings
  01-requirements-audit.md        structure, gaps, currency, owner-quote coverage
  02-cross-cutting-findings.md    shell, themes, type, density, interaction state, credit list
  03-per-section-findings.md      one table per section + scorecard
  04-requirement-traceability.md  row-by-row PASS/PARTIAL/FAIL/UNVERIFIED
  05-fix-backlog.md               tiers + oracle per item + gate additions
fix-proposals-<date>/
  README.md                       coverage table + sequencing
  01-fix-per-finding.md           every ID → fix, effort, ref
  02-design-proposals.md          wireframes, pixel budgets, state tables
```

Finding row format: `| ID | Sev | Status | Finding (what you saw, with numbers) | Evidence tag | Rule violated |`.
Severity: **P0** blocks the operator's task or violates a hard rule / evidence is blind · **P1** clear requirement violation · **P2** craft/consistency · **P3** nit.
IDs by area (`G-`, `B-`, `I-`, `RQ-`, `PI-`…) so fixes and backlog can cite them.

---

## 7. Pitfalls I hit (and how to avoid them)

- **Stale evidence → false positives.** Check image time vs fix-merge time before calling something current.
- **Moved files.** Another session moved my report folder mid-task; verify paths/links before finishing and re-run the link checker.
- **Tracked-doc hygiene.** Remove IPs, ports, local paths, cache paths, tool/model names from tracked docs; run the privacy scan.
- **Over-generalising a theme.** If you only opened dark + one high-contrast variant, say so and generalise only where code is shared.
- **Counting twin rows twice.** Cross-cutting and per-section rows may describe the same defect; say so in the count.
- **Trusting the reviewer ledger.** It had detailed pixel audits yet missed height starvation, dead panes and selected-row contrast; read it for coverage, not for truth.

---

## 8. Reusable prompt (copy/paste)

> Audit the UI/UX and the UI/UX requirements of this project. Do not open a browser; use the screenshot bundles in `<cache>`. Read-only on code and trackers.
> 1. Inventory docs and image bundles; census image sizes/dates per bundle.
> 2. Read the active UI/UX spec, the owner's verbatim UI quotes, and trackers; extract numeric thresholds.
> 3. Read prior audit ledgers; mark known vs new.
> 4. Open every section's latest screenshots (plus risky variants); apply the nitpick checklist (regions/budgets, truncation, prose, state/affordance, a11y by eye, charts/fixtures, consistency, reference diff, proof integrity).
> 5. Verify each P0/P1 with a zoomed crop, a luminance calculation or a source grep.
> 6. Audit the requirements themselves (topology, supersession, conflicts, checkability, granularity, tension, gaps, currency, closed-vs-evidence).
> 7. Write the report in the multi-file structure with IDs, severities, statuses, evidence tags, credit list, limits.
> 8. Produce a fix backlog with a binary oracle per item, one fix per finding, and layout proposals with pixel budgets for P0/P1.
> 9. Run privacy/docs gates; recount severities by script; assert fix coverage = 100 %.

---

## 9. Time/effort profile (for planning)

Roughly 35 full-frame images + 4 crops + ~25 doc reads + ~15 greps/script runs yielded 131 findings and ~25 KB of fix proposals. The two highest-yield activities were **(a)** measuring regions against the spec and **(b)** comparing "closed" rows with the freshest images. Add a subagent per section if the bundle count is large, but keep one author for severity calibration and the final traceability table.

## 10. Honest limits of this method

- Stills can't prove tooltips, keyboard behaviour, animation, real-time data or error recovery — mark `UNVERIFIED` and push to automated tests.
- Pixel estimates from screenshots are ±5 %; quote them as "≈" and verify with DOM measurements when available.
- Sampling is not exhaustive; the coverage matrix tells you what you didn't see.
